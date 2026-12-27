"""Groq LLM adapter using OpenAI-compatible REST endpoint."""

import httpx

from app.services.ai.base import AIProviderError, LLMProvider, LLMResponse

_GROQ_CHAT_URL = "https://api.groq.com/openai/v1/chat/completions"


class GroqLLMProvider(LLMProvider):
    """Chat completion adapter for Groq hosted models."""

    provider_name = "groq"

    def __init__(self, api_key: str, model: str = "llama-3.3-70b-versatile") -> None:
        self.api_key = api_key.strip()
        self.model = model

    async def generate(self, system_prompt: str, user_prompt: str) -> LLMResponse:
        if not self.api_key:
            raise AIProviderError(
                "GROQ_API_KEY is not configured in .env.",
                status_code=503,
            )

        payload = {
            "model": self.model,
            "temperature": 0.2,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
        }
        headers = {
            "Content-Type": "application/json",
            "Authorization": f"Bearer {self.api_key}",
        }

        try:
            async with httpx.AsyncClient(timeout=45.0) as client:
                response = await client.post(_GROQ_CHAT_URL, json=payload, headers=headers)
        except httpx.HTTPError as exc:
            raise AIProviderError(f"Failed to reach Groq API: {exc}") from exc

        if response.status_code >= 400:
            detail = response.text[:300]
            try:
                err_json = response.json()
                detail = str(err_json.get("error", {}).get("message", detail))
            except Exception:
                pass
            raise AIProviderError(
                f"Groq API error ({response.status_code}): {detail}",
                status_code=502 if response.status_code >= 500 else 400,
            )

        data = response.json()
        choices = data.get("choices") or []
        if not choices:
            raise AIProviderError("Groq API returned no choices.")

        content = str(choices[0].get("message", {}).get("content", "")).strip()
        if not content:
            raise AIProviderError("Groq API returned an empty response.")

        usage = data.get("usage") or {}
        prompt_tokens = int(usage.get("prompt_tokens", 0))
        completion_tokens = int(usage.get("completion_tokens", 0))
        total_tokens = int(usage.get("total_tokens", prompt_tokens + completion_tokens))

        return LLMResponse(
            content=content,
            prompt_tokens=prompt_tokens,
            completion_tokens=completion_tokens,
            total_tokens=total_tokens,
            model=self.model,
            provider=self.provider_name,
        )
