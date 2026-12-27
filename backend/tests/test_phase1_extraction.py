"""Phase 1 tests: auth, multi-format extraction, magic-byte validation, macros, and tenant isolation."""

from tests.conftest import (
    make_docx_with_macro_bytes,
    make_valid_docx_bytes,
    make_valid_pdf_bytes,
    make_valid_pptx_bytes,
    make_valid_xlsx_bytes,
    register_and_get_headers,
)


def test_auth_register_login_and_me(client):
    reg = client.post(
        "/api/auth/register",
        json={"email": "alice@example.com", "password": "Password123!"},
    )
    assert reg.status_code == 201
    token = reg.json()["access_token"]

    dup = client.post(
        "/api/auth/register",
        json={"email": "alice@example.com", "password": "Password123!"},
    )
    assert dup.status_code == 409

    bad_login = client.post(
        "/api/auth/login",
        json={"email": "alice@example.com", "password": "WrongPassword"},
    )
    assert bad_login.status_code == 401

    login = client.post(
        "/api/auth/login",
        json={"email": "alice@example.com", "password": "Password123!"},
    )
    assert login.status_code == 200

    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json()["email"] == "alice@example.com"


def test_extract_valid_pdf_docx_xlsx_pptx(client):
    headers = register_and_get_headers(client, "extractor@example.com")

    samples = [
        ("report.pdf", make_valid_pdf_bytes("Quarterly Audit\nZero token extraction works."), "application/pdf", "Quarterly Audit"),
        ("policy.docx", make_valid_docx_bytes(), "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "# Security Policy"),
        ("metrics.xlsx", make_valid_xlsx_bytes(), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "## Metrics"),
        ("deck.pptx", make_valid_pptx_bytes(), "application/vnd.openxmlformats-officedocument.presentationml.presentation", "## Slide 1: DocVault Overview"),
    ]

    for filename, payload, mime, expected_snippet in samples:
        resp = client.post(
            "/api/documents/extract",
            headers=headers,
            files={"file": (filename, payload, mime)},
        )
        assert resp.status_code == 201, f"{filename} failed: {resp.text}"
        data = resp.json()
        assert data["filename"] == filename
        assert expected_snippet in data["clean_markdown"]
        assert data["raw_char_count"] >= data["clean_char_count"]
        assert data["raw_token_count"] >= data["clean_token_count"]
        assert data["estimated_tokens_saved"] >= 0

    history = client.get("/api/documents", headers=headers)
    assert history.status_code == 200
    assert history.json()["total"] == 4


def test_reject_fake_txt_renamed_to_pdf(client):
    """Critical Phase 1 deliverable: reject a plain .txt file disguised as .pdf."""
    headers = register_and_get_headers(client, "spoof@example.com")
    fake_pdf = b"This is plain text pretending to be a PDF document."

    resp = client.post(
        "/api/documents/extract",
        headers=headers,
        files={"file": ("fake.pdf", fake_pdf, "application/pdf")},
    )
    assert resp.status_code == 400
    assert "magic bytes" in resp.json()["detail"].lower()


def test_reject_fake_zip_renamed_to_docx_and_corrupted_pdf(client):
    headers = register_and_get_headers(client, "corrupt@example.com")

    corrupt_pdf = b"%PDF-1.7\n%corrupted-stream-without-trailer"
    resp_pdf = client.post(
        "/api/documents/extract",
        headers=headers,
        files={"file": ("broken.pdf", corrupt_pdf, "application/pdf")},
    )
    assert resp_pdf.status_code == 400

    # Valid ZIP header, but missing [Content_Types].xml and word/document.xml
    import io
    import zipfile

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as zf:
        zf.writestr("hello.txt", "not a docx")
    resp_docx = client.post(
        "/api/documents/extract",
        headers=headers,
        files={"file": ("fake.docx", buf.getvalue(), "application/octet-stream")},
    )
    assert resp_docx.status_code == 400


def test_reject_macro_enabled_and_vba_injected_documents(client):
    headers = register_and_get_headers(client, "macros@example.com")

    resp_ext = client.post(
        "/api/documents/extract",
        headers=headers,
        files={"file": ("invoice.docm", make_valid_docx_bytes(), "application/octet-stream")},
    )
    assert resp_ext.status_code == 400
    assert "macro" in resp_ext.json()["detail"].lower()

    resp_vba = client.post(
        "/api/documents/extract",
        headers=headers,
        files={"file": ("infected.docx", make_docx_with_macro_bytes(), "application/octet-stream")},
    )
    assert resp_vba.status_code == 400
    assert "macro" in resp_vba.json()["detail"].lower()


def test_reject_oversized_file_over_10mb(client):
    headers = register_and_get_headers(client, "size@example.com")
    oversized = b"%PDF-" + (b"0" * (10 * 1024 * 1024 + 32))

    resp = client.post(
        "/api/documents/extract",
        headers=headers,
        files={"file": ("huge.pdf", oversized, "application/pdf")},
    )
    assert resp.status_code == 413


def test_multi_tenant_isolation_between_users(client):
    headers_a = register_and_get_headers(client, "usera@example.com")
    headers_b = register_and_get_headers(client, "userb@example.com")

    upload_a = client.post(
        "/api/documents/extract",
        headers=headers_a,
        files={"file": ("secret_a.pdf", make_valid_pdf_bytes("User A secret content"), "application/pdf")},
    )
    assert upload_a.status_code == 201
    doc_a_id = upload_a.json()["id"]

    list_b = client.get("/api/documents", headers=headers_b)
    assert list_b.status_code == 200
    assert list_b.json()["total"] == 0

    get_b = client.get(f"/api/documents/{doc_a_id}", headers=headers_b)
    assert get_b.status_code == 404

    del_b = client.delete(f"/api/documents/{doc_a_id}", headers=headers_b)
    assert del_b.status_code == 404

    # Owner A still sees and can read their document.
    get_a = client.get(f"/api/documents/{doc_a_id}", headers=headers_a)
    assert get_a.status_code == 200


def test_extract_rate_limit_returns_429(client):
    headers = register_and_get_headers(client, "ratelimit@example.com")
    pdf_bytes = make_valid_pdf_bytes("Rate limit test")

    for _ in range(15):
        ok = client.post(
            "/api/documents/extract",
            headers=headers,
            files={"file": ("doc.pdf", pdf_bytes, "application/pdf")},
        )
        assert ok.status_code == 201

    limited = client.post(
        "/api/documents/extract",
        headers=headers,
        files={"file": ("doc.pdf", pdf_bytes, "application/pdf")},
    )
    assert limited.status_code == 429
    assert "retry-after" in limited.headers


def test_auth_remember_me_and_sliding_refresh(client):
    from datetime import datetime, timedelta, timezone
    import jwt

    from app.core.config import get_settings
    from app.core.security import decode_access_token

    reg = client.post(
        "/api/auth/register",
        json={
            "email": "sliding@example.com",
            "password": "Password123!",
            "remember_me": True,
        },
    )
    assert reg.status_code == 201
    token_3d = reg.json()["access_token"]
    payload_3d = decode_access_token(token_3d)
    assert payload_3d["rem"] is True
    assert (payload_3d["exp"] - payload_3d["iat"]) == 60 * 60 * 24 * 3

    login_short = client.post(
        "/api/auth/login",
        json={
            "email": "sliding@example.com",
            "password": "Password123!",
            "remember_me": False,
        },
    )
    assert login_short.status_code == 200
    payload_1h = decode_access_token(login_short.json()["access_token"])
    assert payload_1h["rem"] is False
    assert (payload_1h["exp"] - payload_1h["iat"]) == 60 * 60

    refreshed = client.post(
        "/api/auth/refresh",
        headers={"Authorization": f"Bearer {token_3d}"},
    )
    assert refreshed.status_code == 200
    refreshed_data = refreshed.json()
    assert refreshed_data["user"]["email"] == "sliding@example.com"
    refreshed_payload = decode_access_token(refreshed_data["access_token"])
    assert refreshed_payload["rem"] is True
    assert (refreshed_payload["exp"] - refreshed_payload["iat"]) == 60 * 60 * 24 * 3

    unauth = client.post("/api/auth/refresh")
    assert unauth.status_code == 401

    settings = get_settings()
    expired_token = jwt.encode(
        {
            "sub": payload_3d["sub"],
            "email": payload_3d["email"],
            "rem": True,
            "iat": datetime.now(timezone.utc) - timedelta(days=4),
            "exp": datetime.now(timezone.utc) - timedelta(days=1),
        },
        settings.jwt_secret_key,
        algorithm=settings.jwt_algorithm,
    )
    expired_resp = client.post(
        "/api/auth/refresh",
        headers={"Authorization": f"Bearer {expired_token}"},
    )
    assert expired_resp.status_code == 401
