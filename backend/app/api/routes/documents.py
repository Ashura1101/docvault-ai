"""Multi-format zero-token document extraction, RAG indexing, and tenant-isolated CRUD endpoints."""

from uuid import UUID

from fastapi import APIRouter, Depends, File, HTTPException, Response, UploadFile, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.config import get_settings
from app.core.database import apply_rls_context, get_db
from app.core.rate_limit import extract_rate_limiter
from app.models.document import Document
from app.models.document_chunk import DocumentChunk
from app.models.user import User
from app.schemas.document import (
    DocumentDetailResponse,
    DocumentIndexResponse,
    DocumentListResponse,
    DocumentSummaryResponse,
)
from app.services.ai.base import AIProviderError, EmbeddingProvider
from app.services.ai.factory import get_embedding_provider, is_embedding_configured
from app.services.extractor import ExtractionError, extract_document
from app.services.file_validator import FileValidationError, validate_uploaded_file
from app.services.rag import index_document_chunks

router = APIRouter(prefix="/documents", tags=["documents"])


def _build_document_summary(doc: Document, chunks_count: int) -> DocumentSummaryResponse:
    return DocumentSummaryResponse(
        id=doc.id,
        filename=doc.filename,
        file_type=doc.file_type,
        file_size_bytes=doc.file_size_bytes,
        raw_char_count=doc.raw_char_count,
        clean_char_count=doc.clean_char_count,
        raw_token_count=doc.raw_token_count,
        clean_token_count=doc.clean_token_count,
        estimated_tokens_saved=doc.estimated_tokens_saved,
        chunks_count=chunks_count,
        created_at=doc.created_at,
    )


def _build_document_detail(doc: Document, chunks_count: int) -> DocumentDetailResponse:
    return DocumentDetailResponse(
        id=doc.id,
        filename=doc.filename,
        file_type=doc.file_type,
        file_size_bytes=doc.file_size_bytes,
        raw_char_count=doc.raw_char_count,
        clean_char_count=doc.clean_char_count,
        raw_token_count=doc.raw_token_count,
        clean_token_count=doc.clean_token_count,
        estimated_tokens_saved=doc.estimated_tokens_saved,
        chunks_count=chunks_count,
        clean_markdown=doc.clean_markdown,
        created_at=doc.created_at,
    )


@router.post(
    "/extract",
    response_model=DocumentDetailResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(extract_rate_limiter)],
)
async def extract_and_store_document(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    embedding_provider: EmbeddingProvider = Depends(get_embedding_provider),
) -> DocumentDetailResponse:
    """Validate uploaded file, extract clean Markdown with 0 AI tokens, and auto-index if configured."""
    settings = get_settings()
    try:
        # Read at most max_file_size_bytes + 1 to reject oversized payloads without exhausting RAM.
        raw_bytes = await file.read(settings.max_file_size_bytes + 1)
    finally:
        await file.close()

    try:
        validated = validate_uploaded_file(file.filename, raw_bytes)
        extracted = extract_document(validated.file_type, validated.content)
    except FileValidationError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc
    except ExtractionError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

    doc = Document(
        user_id=current_user.id,
        filename=validated.filename,
        file_type=validated.file_type,
        file_size_bytes=validated.size_bytes,
        raw_char_count=extracted.raw_char_count,
        clean_char_count=extracted.clean_char_count,
        raw_token_count=extracted.raw_token_count,
        clean_token_count=extracted.clean_token_count,
        clean_markdown=extracted.clean_markdown,
        estimated_tokens_saved=extracted.estimated_tokens_saved,
    )
    db.add(doc)
    db.flush()
    db.refresh(doc)
    base_detail = _build_document_detail(doc, 0)
    db.commit()

    chunks_count = 0
    if is_embedding_configured(settings):
        try:
            apply_rls_context(db, current_user.id)
            chunks_count = await index_document_chunks(db, doc, embedding_provider)
        except AIProviderError:
            db.rollback()
            chunks_count = 0

    return base_detail.model_copy(update={"chunks_count": chunks_count})


@router.post(
    "/{document_id}/index",
    response_model=DocumentIndexResponse,
    dependencies=[Depends(extract_rate_limiter)],
)
async def index_document_for_rag(
    document_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    embedding_provider: EmbeddingProvider = Depends(get_embedding_provider),
) -> DocumentIndexResponse:
    """Chunk an existing user document and store vector embeddings in document_chunks."""
    doc = db.scalar(
        select(Document).where(
            Document.id == document_id,
            Document.user_id == current_user.id,
        )
    )
    if doc is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Document not found.",
        )

    try:
        chunks_indexed = await index_document_chunks(db, doc, embedding_provider)
    except AIProviderError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

    return DocumentIndexResponse(
        document_id=doc.id,
        chunks_indexed=chunks_indexed,
        embedding_provider=embedding_provider.provider_name,
    )


@router.get("", response_model=DocumentListResponse)
def list_documents(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DocumentListResponse:
    """List documents owned by the authenticated user with chunk indexing counts."""
    docs = db.scalars(
        select(Document)
        .where(Document.user_id == current_user.id)
        .order_by(Document.created_at.desc())
    ).all()

    chunk_counts_rows = db.execute(
        select(DocumentChunk.document_id, func.count(DocumentChunk.id))
        .where(DocumentChunk.user_id == current_user.id)
        .group_by(DocumentChunk.document_id)
    ).all()
    chunk_counts = {doc_id: int(count) for doc_id, count in chunk_counts_rows}

    items = [_build_document_summary(doc, chunk_counts.get(doc.id, 0)) for doc in docs]
    return DocumentListResponse(items=items, total=len(items))


@router.get("/{document_id}", response_model=DocumentDetailResponse)
def get_document(
    document_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DocumentDetailResponse:
    """Retrieve a specific document owned by the authenticated user."""
    doc = db.scalar(
        select(Document).where(
            Document.id == document_id,
            Document.user_id == current_user.id,
        )
    )
    if doc is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Document not found.",
        )

    chunks_count = int(
        db.scalar(
            select(func.count(DocumentChunk.id)).where(
                DocumentChunk.document_id == doc.id,
                DocumentChunk.user_id == current_user.id,
            )
        )
        or 0
    )
    return _build_document_detail(doc, chunks_count)


@router.delete("/{document_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_document(
    document_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    """Delete a document owned by the authenticated user."""
    doc = db.scalar(
        select(Document).where(
            Document.id == document_id,
            Document.user_id == current_user.id,
        )
    )
    if doc is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Document not found.",
        )
    db.delete(doc)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
