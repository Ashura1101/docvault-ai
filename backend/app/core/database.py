"""Database engine, session management, and PostgreSQL RLS context helpers."""

from collections.abc import Generator
from uuid import UUID

from sqlalchemy import create_engine, text
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import get_settings


def build_engine(database_url: str) -> Engine:
    """Create a SQLAlchemy engine tuned for Supabase PgBouncer or local SQLite."""
    is_postgres = database_url.startswith("postgresql+psycopg://")
    connect_args: dict = {}
    if is_postgres:
        # Disable server-side prepared statements for Supabase Transaction Pooler (port 6543).
        connect_args["prepare_threshold"] = None
    elif database_url.startswith("sqlite"):
        connect_args["check_same_thread"] = False

    return create_engine(
        database_url,
        pool_pre_ping=True,
        connect_args=connect_args,
    )


_settings = get_settings()
engine = build_engine(_settings.sqlalchemy_database_url)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def get_db() -> Generator[Session, None, None]:
    """Yield a transactional SQLAlchemy session per request."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def apply_rls_context(db: Session, user_id: UUID) -> None:
    """Bind the authenticated user ID into PostgreSQL's transaction-local RLS setting."""
    bind = db.get_bind()
    if bind is not None and bind.dialect.name == "postgresql":
        db.execute(
            text("SELECT set_config('app.current_user_id', :uid, true)"),
            {"uid": str(user_id)},
        )
