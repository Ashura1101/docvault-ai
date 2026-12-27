"""Document extraction, indexing, and history response schemas."""

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, computed_field


class DocumentSummaryResponse(BaseModel):
    """Compact document metadata for history listings."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    filename: str
    file_type: str
    file_size_bytes: int
    raw_char_count: int
    clean_char_count: int
    raw_token_count: int
    clean_token_count: int
    estimated_tokens_saved: int
    chunks_count: int = 0
    created_at: datetime

    @computed_field
    @property
    def savings_percentage(self) -> float:
        """Percentage of tokens saved compared to raw structural markup."""
        if self.raw_token_count <= 0:
            return 0.0
        return round((self.estimated_tokens_saved / self.raw_token_count) * 100, 1)

    @computed_field
    @property
    def is_indexed(self) -> bool:
        """Whether vector chunks are stored for private RAG search."""
        return self.chunks_count > 0


class DocumentDetailResponse(DocumentSummaryResponse):
    """Full document representation including extracted Markdown."""

    clean_markdown: str


class DocumentListResponse(BaseModel):
    """Paginated/scoped list of a user's documents."""

    items: list[DocumentSummaryResponse]
    total: int


class DocumentIndexResponse(BaseModel):
    """Result of chunking and embedding a document for RAG."""

    document_id: UUID
    chunks_indexed: int
    embedding_provider: str
