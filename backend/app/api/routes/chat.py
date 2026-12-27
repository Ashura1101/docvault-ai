"""Private RAG chat endpoints strictly isolated per authenticated user."""

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.core.rate_limit import chat_rate_limiter
from app.models.chat_message import ChatMessage
from app.models.user import User
from app.schemas.chat import (
    ChatHistoryItem,
    ChatHistoryResponse,
    ChatRequest,
    ChatResponse,
    ChatSource,
)
from app.services.ai.base import AIProviderError, EmbeddingProvider, LLMProvider
from app.services.ai.factory import get_embedding_provider, get_llm_provider
from app.services.rag import answer_question

router = APIRouter(prefix="/chat", tags=["chat"])


@router.post(
    "",
    response_model=ChatResponse,
    dependencies=[Depends(chat_rate_limiter)],
)
async def chat_with_documents(
    payload: ChatRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    llm_provider: LLMProvider = Depends(get_llm_provider),
    embedding_provider: EmbeddingProvider = Depends(get_embedding_provider),
) -> ChatResponse:
    """Retrieve top-4 tenant-isolated fragments and answer using the configured LLM adapter."""
    try:
        result = await answer_question(
            db=db,
            user=current_user,
            question=payload.question,
            document_id=payload.document_id,
            redact_pii=payload.redact_pii,
            llm_provider=llm_provider,
            embedding_provider=embedding_provider,
        )
    except AIProviderError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

    sources = [
        ChatSource(
            document_id=src.document_id,
            filename=src.filename,
            chunk_index=src.chunk_index,
            excerpt=src.content[:260].strip() + ("..." if len(src.content) > 260 else ""),
            similarity_score=src.similarity_score,
        )
        for src in result.sources
    ]

    return ChatResponse(
        answer=result.answer,
        sources=sources,
        tokens_used=result.tokens_used,
        prompt_tokens=result.prompt_tokens,
        completion_tokens=result.completion_tokens,
        provider=result.provider,
        model=result.model,
        pii_redacted=result.pii_redacted,
        pii_redactions_count=result.pii_redactions_count,
        created_at=result.created_at,
    )


@router.get("/history", response_model=ChatHistoryResponse)
def get_chat_history(
    document_id: UUID | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ChatHistoryResponse:
    """Return persisted chat messages scoped strictly to the authenticated user."""
    stmt = select(ChatMessage).where(ChatMessage.user_id == current_user.id)
    if document_id is not None:
        stmt = stmt.where(ChatMessage.document_id == document_id)
    stmt = stmt.order_by(ChatMessage.created_at.asc())

    messages = db.scalars(stmt).all()
    items = [ChatHistoryItem.model_validate(msg) for msg in messages]
    return ChatHistoryResponse(items=items, total=len(items))


@router.delete("/history", status_code=status.HTTP_204_NO_CONTENT)
def clear_chat_history(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    """Delete all chat messages belonging to the authenticated user."""
    db.execute(delete(ChatMessage).where(ChatMessage.user_id == current_user.id))
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
