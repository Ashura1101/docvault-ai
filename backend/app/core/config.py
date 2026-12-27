"""Application configuration loaded exclusively from environment variables."""

from functools import lru_cache
import os
from pathlib import Path
import sys
from typing import List

from pydantic import field_validator
from pydantic_settings import BaseSettings, PydanticBaseSettingsSource, SettingsConfigDict

_ROOT_ENV = Path(__file__).resolve().parents[3] / ".env"
_BACKEND_ENV = Path(__file__).resolve().parents[2] / ".env"


class Settings(BaseSettings):
    """Typed application settings backed by .env and process environment."""

    model_config = SettingsConfigDict(
        env_file=(str(_ROOT_ENV), str(_BACKEND_ENV)),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "DocVault AI"
    environment: str = "development"

    database_url: str = "sqlite:///./docvault_dev.db"

    jwt_secret_key: str
    jwt_algorithm: str = "HS256"
    jwt_access_token_expire_minutes: int = 60
    jwt_remember_me_expire_minutes: int = 60 * 24 * 3  # 3 days sliding session

    cors_origins: str = "http://localhost:3000"

    rate_limit_enabled: bool = True
    rate_limit_extract_per_minute: int = 15
    rate_limit_auth_per_minute: int = 20
    rate_limit_chat_per_minute: int = 20

    tiktoken_encoding: str = "cl100k_base"
    max_file_size_bytes: int = 10 * 1024 * 1024  # 10 MB

    # Phase 2: AI Providers & RAG Settings
    llm_provider: str = "gemini"
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.5-flash-lite"
    groq_api_key: str = ""
    groq_model: str = "llama-3.3-70b-versatile"

    embedding_provider: str = "gemini"
    gemini_embedding_model: str = "gemini-embedding-001"
    local_embedding_model: str = "intfloat/multilingual-e5-base"
    embedding_dimensions: int = 768

    rag_chunk_size_tokens: int = 400
    rag_chunk_overlap_tokens: int = 50
    rag_top_k: int = 4

    @classmethod
    def settings_customise_sources(
        cls,
        settings_cls: type[BaseSettings],
        init_settings: PydanticBaseSettingsSource,
        env_settings: PydanticBaseSettingsSource,
        dotenv_settings: PydanticBaseSettingsSource,
        file_secret_settings: PydanticBaseSettingsSource,
    ) -> tuple[PydanticBaseSettingsSource, ...]:
        """Prefer project .env over stale OS env vars in runtime, but keep env precedence in pytest."""
        if "pytest" in sys.modules or "PYTEST_CURRENT_TEST" in os.environ:
            return (init_settings, env_settings, dotenv_settings, file_secret_settings)
        return (init_settings, dotenv_settings, env_settings, file_secret_settings)

    @field_validator("jwt_secret_key")
    @classmethod
    def validate_jwt_secret_key(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("JWT_SECRET_KEY must be set and non-empty.")
        if cleaned == "change-this-to-a-long-random-secret-at-least-32-chars":
            raise ValueError(
                "JWT_SECRET_KEY still uses the placeholder value. Set a strong secret in .env."
            )
        return cleaned

    @property
    def sqlalchemy_database_url(self) -> str:
        """Normalize Supabase/PostgreSQL connection strings to psycopg v3 driver."""
        url = self.database_url.strip()
        if url.startswith("postgres://"):
            return "postgresql+psycopg://" + url[len("postgres://") :]
        if url.startswith("postgresql://"):
            return "postgresql+psycopg://" + url[len("postgresql://") :]
        return url

    @property
    def cors_origin_list(self) -> List[str]:
        """Return parsed list of allowed CORS origins."""
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return cached Settings instance."""
    return Settings()
