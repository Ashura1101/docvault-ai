"""Abstract interfaces and shared helpers for AI chat and embedding adapters."""

from abc import ABC, abstractmethod
from dataclasses import dataclass
import math


class AIProviderError(Exception):
    """Raised when an AI or embedding provider fails or is misconfigured."""

    def __init__(self, message: str, status_code: int = 502) -> None:
        super().__init__(message)
        self.message = message
        self.status_code = status_code


@dataclass(frozen=True)
class LLMResponse:
    """Normalized LLM generation output with exact token usage accounting."""

    content: str
    prompt_tokens: int
    completion_tokens: int
    total_tokens: int
    model: str
    provider: str


def l2_normalize(vector: list[float]) -> list[float]:
    """Return L2-normalized embedding vector for consistent cosine similarity."""
    norm = math.sqrt(sum(v * v for v in vector))
    if norm == 0.0:
        return vector
    return [v / norm for v in vector]


class LLMProvider(ABC):
    """Strategy interface for chat completion providers (Gemini, Groq, etc.)."""

    provider_name: str

    @abstractmethod
    async def generate(self, system_prompt: str, user_prompt: str) -> LLMResponse:
        """Generate a grounded completion and return text + exact token counts."""


class EmbeddingProvider(ABC):
    """Strategy interface for embedding providers (Gemini API, local sentence-transformers)."""

    provider_name: str

    @abstractmethod
    async def embed_texts(self, texts: list[str], task_type: str = "document") -> list[list[float]]:
        """Generate normalized embedding vectors for a batch of texts."""

    async def embed_query(self, query: str) -> list[float]:
        """Generate a normalized embedding vector for a search query."""
        vectors = await self.embed_texts([query], task_type="query")
        return vectors[0]
