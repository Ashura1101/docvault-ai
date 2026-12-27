"""Phase 2 tests: Markdown chunking, PII redaction, RAG citations, rate limiting, and tenant isolation."""

import hashlib
import re

from app.main import app
from app.services.ai.base import EmbeddingProvider, LLMProvider, LLMResponse, l2_normalize
from app.services.ai.factory import get_embedding_provider, get_llm_provider
from app.services.chunker import chunk_markdown
from app.services.pii_redactor import redact_pii_text
from tests.conftest import make_valid_pdf_bytes, register_and_get_headers


class FakeEmbeddingProvider(EmbeddingProvider):
    """Deterministic 768-dim hashing embedding provider for isolated tests."""

    provider_name = "fake-embedding"

    def _embed(self, text: str) -> list[float]:
        vec = [0.0] * 768
        tokens = re.findall(r"[a-z0-9_]+", text.lower())
        if not tokens:
            vec[0] = 1.0
            return vec
        for tok in tokens:
            digest = hashlib.sha256(tok.encode("utf-8")).digest()
            idx = int.from_bytes(digest[:2], "big") % 768
            sign = 1.0 if (digest[2] & 1) == 0 else -1.0
            vec[idx] += sign
        return l2_normalize(vec)

    async def embed_texts(self, texts: list[str], task_type: str = "document") -> list[list[float]]:
        return [self._embed(t) for t in texts]


class FakeLLMProvider(LLMProvider):
    """Captures prompts sent to the external LLM and returns exact token counts."""

    provider_name = "fake-llm"

    def __init__(self) -> None:
        self.calls: list[tuple[str, str]] = []

    async def generate(self, system_prompt: str, user_prompt: str) -> LLMResponse:
        self.calls.append((system_prompt, user_prompt))
        prompt_tokens = max(1, len(system_prompt.split()) + len(user_prompt.split()))
        completion_tokens = 18
        return LLMResponse(
            content="Respuesta basada en el contexto recuperado [Documento: policy.pdf | Fragmento #0].",
            prompt_tokens=prompt_tokens,
            completion_tokens=completion_tokens,
            total_tokens=prompt_tokens + completion_tokens,
            model="fake-model-1",
            provider=self.provider_name,
        )


def test_markdown_chunker_respects_headings_and_overlap():
    section_a = "# Section One\n\n" + ("Alpha architecture details for security compliance. " * 25)
    section_b = "## Section Two\n\n" + ("Beta retrieval pipeline with pgvector storage. " * 25)
    doc_md = f"{section_a}\n\n{section_b}"

    chunks = chunk_markdown(doc_md, chunk_size_tokens=120, overlap_tokens=20)
    assert len(chunks) >= 3
    assert [c.chunk_index for c in chunks] == list(range(len(chunks)))
    assert chunks[0].content.startswith("# Section One")
    assert any("## Section Two" in c.content for c in chunks)
    assert all(0 < c.token_count <= 130 for c in chunks)


def test_pii_redactor_masks_emails_phones_cards_and_ids():
    raw_text = (
        "Contacto: maria.lopez@empresa.com, tel +58 414-555-1234, "
        "tarjeta 4532-1234-5678-9010, cedula V-19876543 y SSN 123-45-6789. "
        "Fecha normal: 2026-12-26."
    )
    result = redact_pii_text(raw_text)

    assert "maria.lopez@empresa.com" not in result.redacted_text
    assert "4532-1234-5678-9010" not in result.redacted_text
    assert "V-19876543" not in result.redacted_text
    assert "123-45-6789" not in result.redacted_text
    assert "414-555-1234" not in result.redacted_text
    assert "[REDACTED_EMAIL]" in result.redacted_text
    assert "[REDACTED_CARD]" in result.redacted_text
    assert "[REDACTED_ID]" in result.redacted_text
    assert "[REDACTED_PHONE]" in result.redacted_text
    assert "2026-12-26" in result.redacted_text
    assert result.redactions_count >= 5


def test_multi_tenant_rag_isolation_user_b_cannot_access_user_a_chunks(client):
    """Critical Phase 2 security deliverable: User B cannot retrieve User A chunks even by forcing document_id."""
    fake_llm = FakeLLMProvider()
    fake_embed = FakeEmbeddingProvider()
    app.dependency_overrides[get_llm_provider] = lambda: fake_llm
    app.dependency_overrides[get_embedding_provider] = lambda: fake_embed

    headers_a = register_and_get_headers(client, "tenant_a@example.com")
    headers_b = register_and_get_headers(client, "tenant_b@example.com")

    # User A uploads & indexes a confidential document
    up_a = client.post(
        "/api/documents/extract",
        headers=headers_a,
        files={
            "file": (
                "confidential_a.pdf",
                make_valid_pdf_bytes("Confidential Secret Token: SECRET_ALPHA_9981."),
                "application/pdf",
            )
        },
    )
    assert up_a.status_code == 201
    doc_a_id = up_a.json()["id"]
    idx_a = client.post(f"/api/documents/{doc_a_id}/index", headers=headers_a)
    assert idx_a.status_code == 200
    assert idx_a.json()["chunks_indexed"] >= 1

    # User B uploads & indexes their own document
    up_b = client.post(
        "/api/documents/extract",
        headers=headers_b,
        files={
            "file": (
                "public_b.pdf",
                make_valid_pdf_bytes("User B handbook: PUBLIC_BETA_1234."),
                "application/pdf",
            )
        },
    )
    assert up_b.status_code == 201
    doc_b_id = up_b.json()["id"]
    idx_b = client.post(f"/api/documents/{doc_b_id}/index", headers=headers_b)
    assert idx_b.status_code == 200

    # 1) User B attempts to index User A's document -> 404
    cross_idx = client.post(f"/api/documents/{doc_a_id}/index", headers=headers_b)
    assert cross_idx.status_code == 404

    # 2) User B forces User A's document_id in /api/chat -> 404 and LLM is NOT invoked
    calls_before = len(fake_llm.calls)
    forced_chat = client.post(
        "/api/chat",
        headers=headers_b,
        json={"question": "What is SECRET_ALPHA_9981?", "document_id": doc_a_id},
    )
    assert forced_chat.status_code == 404
    assert len(fake_llm.calls) == calls_before

    # 3) User B searches across "all documents" (document_id=None) -> never leaks User A's chunks
    all_chat = client.post(
        "/api/chat",
        headers=headers_b,
        json={"question": "Tell me about SECRET_ALPHA_9981", "document_id": None},
    )
    assert all_chat.status_code == 200
    body = all_chat.json()
    assert len(body["sources"]) >= 1
    assert all(src["document_id"] == doc_b_id for src in body["sources"])
    assert all(src["document_id"] != doc_a_id for src in body["sources"])
    _, sent_prompt = fake_llm.calls[-1]
    assert "SECRET_ALPHA_9981" not in sent_prompt.split("Pregunta del usuario:")[0]


def test_chat_rag_returns_sources_citations_and_token_count(client):
    fake_llm = FakeLLMProvider()
    fake_embed = FakeEmbeddingProvider()
    app.dependency_overrides[get_llm_provider] = lambda: fake_llm
    app.dependency_overrides[get_embedding_provider] = lambda: fake_embed

    headers = register_and_get_headers(client, "rag_user@example.com")
    up = client.post(
        "/api/documents/extract",
        headers=headers,
        files={
            "file": (
                "policy.pdf",
                make_valid_pdf_bytes("Incubator report: Weekly births 513720 in Portuguesa."),
                "application/pdf",
            )
        },
    )
    assert up.status_code == 201
    doc_id = up.json()["id"]

    idx = client.post(f"/api/documents/{doc_id}/index", headers=headers)
    assert idx.status_code == 200
    assert idx.json()["chunks_indexed"] >= 1

    chat_resp = client.post(
        "/api/chat",
        headers=headers,
        json={"question": "How many weekly births were reported?", "document_id": doc_id},
    )
    assert chat_resp.status_code == 200
    data = chat_resp.json()
    assert data["tokens_used"] == data["prompt_tokens"] + data["completion_tokens"]
    assert data["tokens_used"] > 0
    assert data["provider"] == "fake-llm"
    assert len(data["sources"]) == 1
    assert data["sources"][0]["filename"] == "policy.pdf"
    assert data["sources"][0]["chunk_index"] == 0

    history = client.get("/api/chat/history", headers=headers)
    assert history.status_code == 200
    assert history.json()["total"] == 2


def test_chat_pii_redaction_strips_sensitive_data_before_llm(client):
    fake_llm = FakeLLMProvider()
    fake_embed = FakeEmbeddingProvider()
    app.dependency_overrides[get_llm_provider] = lambda: fake_llm
    app.dependency_overrides[get_embedding_provider] = lambda: fake_embed

    headers = register_and_get_headers(client, "pii_user@example.com")
    up = client.post(
        "/api/documents/extract",
        headers=headers,
        files={
            "file": (
                "clients.pdf",
                make_valid_pdf_bytes("Client email private.client@bank.com phone +58 412-555-8899."),
                "application/pdf",
            )
        },
    )
    doc_id = up.json()["id"]
    client.post(f"/api/documents/{doc_id}/index", headers=headers)

    resp = client.post(
        "/api/chat",
        headers=headers,
        json={
            "question": "Check contact for private.client@bank.com",
            "document_id": doc_id,
            "redact_pii": True,
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["pii_redacted"] is True
    assert data["pii_redactions_count"] >= 3

    system_prompt, user_prompt = fake_llm.calls[-1]
    assert "private.client@bank.com" not in user_prompt
    assert "412-555-8899" not in user_prompt
    assert "[REDACTED_EMAIL]" in user_prompt
    assert "[REDACTED_PHONE]" in user_prompt
    assert "DATOS NO CONFIABLES" in system_prompt


def test_chat_rate_limit_returns_429(client):
    fake_llm = FakeLLMProvider()
    fake_embed = FakeEmbeddingProvider()
    app.dependency_overrides[get_llm_provider] = lambda: fake_llm
    app.dependency_overrides[get_embedding_provider] = lambda: fake_embed

    headers = register_and_get_headers(client, "chat_rl@example.com")
    up = client.post(
        "/api/documents/extract",
        headers=headers,
        files={"file": ("doc.pdf", make_valid_pdf_bytes("Rate limit RAG text."), "application/pdf")},
    )
    doc_id = up.json()["id"]
    client.post(f"/api/documents/{doc_id}/index", headers=headers)

    for _ in range(20):
        ok = client.post(
            "/api/chat",
            headers=headers,
            json={"question": "Summarize doc", "document_id": doc_id},
        )
        assert ok.status_code == 200

    limited = client.post(
        "/api/chat",
        headers=headers,
        json={"question": "Summarize doc", "document_id": doc_id},
    )
    assert limited.status_code == 429
    assert "retry-after" in limited.headers
