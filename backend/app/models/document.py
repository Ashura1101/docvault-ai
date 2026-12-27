"""Document ORM model."""

from datetime import datetime, timezone
import uuid

from sqlalchemy import DateTime, ForeignKey, Integer, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, GUID


class Document(Base):
    """Extracted document stored per user with token optimization metrics."""

    __tablename__ = "documents"

    id: Mapped[uuid.UUID] = mapped_column(GUID(), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(
        GUID(),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    filename: Mapped[str] = mapped_column(Text, nullable=False)
    file_type: Mapped[str] = mapped_column(Text, nullable=False)
    file_size_bytes: Mapped[int] = mapped_column(Integer, nullable=False)
    raw_char_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    clean_char_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    raw_token_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    clean_token_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    clean_markdown: Mapped[str] = mapped_column(Text, nullable=False)
    estimated_tokens_saved: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )

    user = relationship("User", back_populates="documents")
    chunks = relationship("DocumentChunk", back_populates="document", cascade="all, delete-orphan")
