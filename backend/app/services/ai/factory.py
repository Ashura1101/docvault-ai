"""Provider factory resolving LLM and Embedding strategies from environment settings."""

from app.core.config import Settings, get_settings
from app.services.ai.base import AIProviderError, EmbeddingProvider, LLMProvider
from app.services.ai.gemini_provider import GeminiEmbeddingProvider, GeminiLLMProvider
from app.services.ai.groq_provider import GroqLLMProvider
from app.services.ai.local_embeddings import LocalEmbeddingProvider


def is_embedding_configured(settings: Settings | None = None) -> bool:
    """Return True if the active embedding provider has required configuration."""
    cfg = settings or get_settings()
    provider = cfg.embedding_provider.strip().lower()
    if provider == "gemini":
        return bool(cfg.gemini_api_key.strip())
    if provider == "local":
        return True
    return False


def get_llm_provider() -> LLMProvider:
    """Instantiate the configured LLM strategy."""
    settings = get_settings()
    provider = settings.llm_provider.strip().lower()
    if provider == "gemini":
        return GeminiLLMProvider(
            api_key=settings.gemini_api_key,
            model=settings.gemini_model,
        )
    if provider == "groq":
        return GroqLLMProvider(
            api_key=settings.groq_api_key,
            model=settings.groq_model,
        )
    raise AIProviderError(
        f"Unsupported LLM_PROVIDER '{settings.llm_provider}'. Use 'gemini' or 'groq'.",
        status_code=500,
    )


def get_embedding_provider() -> EmbeddingProvider:
    """Instantiate the configured Embedding strategy."""
    settings = get_settings()
    provider = settings.embedding_provider.strip().lower()
    if provider == "gemini":
        return GeminiEmbeddingProvider(
            api_key=settings.gemini_api_key,
            model=settings.gemini_embedding_model,
            dimensions=settings.embedding_dimensions,
        )
    if provider == "local":
        return LocalEmbeddingProvider(
            model_name=settings.local_embedding_model,
            dimensions=settings.embedding_dimensions,
        )
    raise AIProviderError(
        f"Unsupported EMBEDDING_PROVIDER '{settings.embedding_provider}'. Use 'gemini' or 'local'.",
        status_code=500,
    )
