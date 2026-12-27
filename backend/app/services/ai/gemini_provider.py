"""Google Gemini adapters for chat generation and 768-dim embeddings via REST API."""

import httpx

from app.services.ai.base import (
    AIProviderError,
    EmbeddingProvider,
    LLMProvider,
    LLMResponse,
    l2_normalize,
)

_GEMINI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta"


class GeminiLLMProvider(LLMProvider):
    """Chat completion adapter using Google Gemini REST API."""

    provider_name = "gemini"

    def __init__(self, api_key: str, model: str = "gemini-3.5-flash-lite") -> None:
        self.api_key = api_key.strip()
        self.model = model

    async def generate(self, system_prompt: str, user_prompt: str) -> LLMResponse:
        if not self.api_key:
            raise AIProviderError(
                "GEMINI_API_KEY is not configured in .env.",
                status_code=503,
            )

        url = f"{_GEMINI_BASE_URL}/models/{self.model}:generateContent"
        payload = {
            "systemInstruction": {"parts": [{"text": system_prompt}]},
            "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
            "generationConfig": {"temperature": 0.2},
        }
        headers = {
            "Content-Type": "application/json",
            "x-goog-api-key": self.api_key,
        }

        try:
            async with httpx.AsyncClient(timeout=45.0) as client:
                response = await client.post(url, json=payload, headers=headers)
        except httpx.HTTPError as exc:
            raise AIProviderError(f"Failed to reach Gemini API: {exc}") from exc

        if response.status_code >= 400:
            detail = _extract_error_message(response)
            raise AIProviderError(
                f"Gemini API error ({response.status_code}): {detail}",
                status_code=502 if response.status_code >= 500 else 400,
            )

        data = response.json()
        candidates = data.get("candidates") or []
        if not candidates:
            raise AIProviderError("Gemini API returned no candidates.")

        parts = candidates[0].get("content", {}).get("parts") or []
        answer_text = "".join(p.get("text", "") for p in parts).strip()
        if not answer_text:
            raise AIProviderError("Gemini API returned an empty response.")

        usage = data.get("usageMetadata") or {}
        prompt_tokens = int(usage.get("promptTokenCount", 0))
        completion_tokens = int(usage.get("candidatesTokenCount", 0))
        total_tokens = int(usage.get("totalTokenCount", prompt_tokens + completion_tokens))

        return LLMResponse(
            content=answer_text,
            prompt_tokens=prompt_tokens,
            completion_tokens=completion_tokens,
            total_tokens=total_tokens,
            model=self.model,
            provider=self.provider_name,
        )


class GeminiEmbeddingProvider(EmbeddingProvider):
    """Embedding adapter using Google Gemini embedding model (768 dims)."""

    provider_name = "gemini"

    def __init__(
        self,
        api_key: str,
        model: str = "gemini-embedding-001",
        dimensions: int = 768,
    ) -> None:
        self.api_key = api_key.strip()
        self.model = model
        self.dimensions = dimensions

    async def embed_texts(self, texts: list[str], task_type: str = "document") -> list[list[float]]:
        if not texts:
            return []
        if not self.api_key:
            raise AIProviderError(
                "GEMINI_API_KEY is not configured in .env for embeddings.",
                status_code=503,
            )

        gemini_task = "RETRIEVAL_QUERY" if task_type == "query" else "RETRIEVAL_DOCUMENT"
        url = f"{_GEMINI_BASE_URL}/models/{self.model}:batchEmbedContents"
        headers = {
            "Content-Type": "application/json",
            "x-goog-api-key": self.api_key,
        }

        vectors: list[list[float]] = []
        batch_size = 100
        async with httpx.AsyncClient(timeout=45.0) as client:
            for start in range(0, len(texts), batch_size):
                batch = texts[start : start + batch_size]
                requests_payload = [
                    {
                        "model": f"models/{self.model}",
                        "content": {"parts": [{"text": text}]},
                        "taskType": gemini_task,
                        "outputDimensionality": self.dimensions,
                    }
                    for text in batch
                ]
                try:
                    response = await client.post(
                        url,
                        json={"requests": requests_payload},
                        headers=headers,
                    )
                except httpx.HTTPError as exc:
                    raise AIProviderError(f"Failed to reach Gemini Embeddings API: {exc}") from exc

                if response.status_code >= 400:
                    detail = _extract_error_message(response)
                    raise AIProviderError(
                        f"Gemini Embeddings error ({response.status_code}): {detail}",
                        status_code=502 if response.status_code >= 500 else 400,
                    )

                data = response.json()
                embeddings = data.get("embeddings") or []
                if len(embeddings) != len(batch):
                    raise AIProviderError("Gemini Embeddings returned an unexpected vector count.")

                for item in embeddings:
                    values = [float(x) for x in item.get("values", [])]
                    if len(values) != self.dimensions:
                        raise AIProviderError(
                            f"Expected {self.dimensions}-dim embedding, got {len(values)}."
                        )
                    vectors.append(l2_normalize(values))

        return vectors


def _extract_error_message(response: httpx.Response) -> str:
    try:
        payload = response.json()
        if isinstance(payload.get("error"), dict):
            return str(payload["error"].get("message", response.text))
    except Exception:
        pass
    return response.text[:300]
