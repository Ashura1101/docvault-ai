"""Private RAG chat request and response schemas."""

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class ChatRequest(BaseModel):
    """Question payload scoped optionally to a single document."""

    question: str = Field(min_length=2, max_length=2000)
    document_id: UUID | None = None
    redact_pii: bool = False


class ChatSource(BaseModel):
    """Citation pointing to a specific document fragment."""

    document_id: UUID
    filename: str
    chunk_index: int
    excerpt: str
    similarity_score: float


class ChatResponse(BaseModel):
    """Grounded RAG answer with citations and exact token usage."""

    answer: str
    sources: list[ChatSource]
    tokens_used: int
    prompt_tokens: int
    completion_tokens: int
    provider: str
    model: str
    pii_redacted: bool
    pii_redactions_count: int
    created_at: datetime


class ChatHistoryItem(BaseModel):
    """Stored message from chat_messages table."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    document_id: UUID | None
    role: str
    content: str
    tokens_used: int
    created_at: datetime


class ChatHistoryResponse(BaseModel):
    """Scoped chat history for the authenticated user."""

    items: list[ChatHistoryItem]
    total: int
