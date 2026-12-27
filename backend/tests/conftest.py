"""Pytest fixtures and synthetic multi-format document factories."""

import io
import os
import zipfile

# Configure isolated test environment before importing app modules.
os.environ["JWT_SECRET_KEY"] = "test-only-super-secret-key-at-least-32-characters-long"
os.environ["DATABASE_URL"] = "sqlite:///:memory:"
os.environ["RATE_LIMIT_ENABLED"] = "true"
os.environ["RATE_LIMIT_EXTRACT_PER_MINUTE"] = "15"
os.environ["RATE_LIMIT_AUTH_PER_MINUTE"] = "20"
os.environ["RATE_LIMIT_CHAT_PER_MINUTE"] = "20"

import docx
from fastapi.testclient import TestClient
import pymupdf as fitz
import openpyxl
from pptx import Presentation
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.database import get_db
from app.core.rate_limit import auth_rate_limiter, chat_rate_limiter, extract_rate_limiter
from app.main import app
from app.models import Base

_test_engine = create_engine(
    "sqlite:///:memory:",
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
_TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=_test_engine)


def _override_get_db():
    db: Session = _TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


@pytest.fixture(autouse=True)
def setup_database():
    """Recreate schema and clear rate limiters before each test."""
    Base.metadata.drop_all(bind=_test_engine)
    Base.metadata.create_all(bind=_test_engine)
    auth_rate_limiter.reset()
    extract_rate_limiter.reset()
    chat_rate_limiter.reset()
    app.dependency_overrides[get_db] = _override_get_db
    yield
    app.dependency_overrides.clear()


@pytest.fixture()
def client() -> TestClient:
    """FastAPI TestClient backed by isolated in-memory SQLite."""
    with TestClient(app) as test_client:
        yield test_client


def make_valid_pdf_bytes(text: str = "DocVault AI PDF Extraction Test\nRow 1: Architecture") -> bytes:
    """Generate a real multi-line PDF in memory using PyMuPDF."""
    doc = fitz.open()
    page = doc.new_page()
    page.insert_text((72, 72), text, fontsize=12)
    pdf_bytes = doc.tobytes()
    doc.close()
    return pdf_bytes


def make_valid_docx_bytes() -> bytes:
    """Generate a real DOCX with heading, paragraph, and table in memory."""
    document = docx.Document()
    document.add_heading("Security Policy", level=1)
    document.add_paragraph("All documents are isolated by tenant.")
    table = document.add_table(rows=2, cols=2)
    table.cell(0, 0).text = "Control"
    table.cell(0, 1).text = "Status"
    table.cell(1, 0).text = "RLS"
    table.cell(1, 1).text = "Enabled"
    buf = io.BytesIO()
    document.save(buf)
    return buf.getvalue()


def make_valid_xlsx_bytes() -> bytes:
    """Generate a real XLSX workbook in memory."""
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Metrics"
    ws.append(["Format", "TokensSaved"])
    ws.append(["PDF", 1200])
    ws.append(["DOCX", 850])
    buf = io.BytesIO()
    wb.save(buf)
    wb.close()
    return buf.getvalue()


def make_valid_pptx_bytes() -> bytes:
    """Generate a real PPTX deck in memory."""
    prs = Presentation()
    slide = prs.slides.add_slide(prs.slide_layouts[1])
    slide.shapes.title.text = "DocVault Overview"
    slide.placeholders[1].text = "Zero-token deterministic Markdown extraction."
    buf = io.BytesIO()
    prs.save(buf)
    return buf.getvalue()


def make_docx_with_macro_bytes() -> bytes:
    """Inject a fake vbaProject.bin entry into a valid DOCX archive."""
    base_bytes = make_valid_docx_bytes()
    out = io.BytesIO()
    with zipfile.ZipFile(io.BytesIO(base_bytes), "r") as src:
        with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as dst:
            for item in src.infolist():
                dst.writestr(item, src.read(item.filename))
            dst.writestr("word/vbaProject.bin", b"FAKE_VBA_MACRO_PAYLOAD")
    return out.getvalue()


def register_and_get_headers(client: TestClient, email: str, password: str = "StrongPass123!") -> dict[str, str]:
    """Register a user and return Authorization headers."""
    resp = client.post("/api/auth/register", json={"email": email, "password": password})
    assert resp.status_code == 201, resp.text
    token = resp.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}
