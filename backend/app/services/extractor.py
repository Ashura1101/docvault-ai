"""Deterministic zero-token multi-format document extraction and token savings metrics."""

from dataclasses import dataclass
from functools import lru_cache
import io
import re
import zipfile

import docx
from docx.document import Document as DocxDocument
from docx.oxml.table import CT_Tbl
from docx.oxml.text.paragraph import CT_P
from docx.table import Table as DocxTable
from docx.text.paragraph import Paragraph as DocxParagraph
import pymupdf as fitz
import openpyxl
from pptx import Presentation
import tiktoken

from app.core.config import get_settings


class ExtractionError(Exception):
    """Raised when a valid file contains no extractable text or fails extraction."""

    def __init__(self, message: str, status_code: int = 422) -> None:
        super().__init__(message)
        self.message = message
        self.status_code = status_code


@dataclass(frozen=True)
class ExtractionResult:
    """Clean Markdown output plus character and token savings statistics."""

    clean_markdown: str
    raw_char_count: int
    clean_char_count: int
    raw_token_count: int
    clean_token_count: int
    estimated_tokens_saved: int
    savings_percentage: float


@lru_cache(maxsize=4)
def _get_encoding(encoding_name: str) -> tiktoken.Encoding:
    return tiktoken.get_encoding(encoding_name)


def count_tokens(text: str, encoding_name: str) -> int:
    """Count tokens using tiktoken, sampling proportionally for huge raw XML/XHTML payloads."""
    if not text:
        return 0
    encoding = _get_encoding(encoding_name)
    sample_threshold = 400_000
    if len(text) <= sample_threshold:
        return len(encoding.encode(text, disallowed_special=()))

    # Sample head + middle + tail to stay responsive on very dense raw XML payloads.
    chunk_size = 100_000
    mid_start = max(0, (len(text) - chunk_size) // 2)
    sample = text[:chunk_size] + text[mid_start : mid_start + chunk_size] + text[-chunk_size:]
    sample_tokens = len(encoding.encode(sample, disallowed_special=()))
    return max(sample_tokens, int(round(sample_tokens * (len(text) / len(sample)))))


def normalize_markdown(text: str) -> str:
    """Strip control artifacts, trailing spaces, and excessive blank lines."""
    normalized = text.replace("\r\n", "\n").replace("\r", "\n")
    normalized = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]", "", normalized)

    cleaned_lines: list[str] = []
    for line in normalized.split("\n"):
        stripped_right = line.rstrip()
        # Preserve Markdown table spacing while collapsing redundant inline whitespace elsewhere.
        if not stripped_right.lstrip().startswith("|"):
            stripped_right = re.sub(r"[ \t]{2,}", " ", stripped_right)
        cleaned_lines.append(stripped_right)

    joined = "\n".join(cleaned_lines)
    joined = re.sub(r"\n{3,}", "\n\n", joined)
    return joined.strip()


def _escape_md_cell(value: object) -> str:
    if value is None:
        return ""
    text = str(value).replace("\r\n", " ").replace("\n", " ").replace("|", "\\|")
    return re.sub(r"\s+", " ", text).strip()


def _rows_to_markdown_table(rows: list[list[str]]) -> str:
    if not rows:
        return ""
    col_count = max(len(r) for r in rows)
    if col_count == 0:
        return ""
    padded = [r + [""] * (col_count - len(r)) for r in rows]
    header = "| " + " | ".join(padded[0]) + " |"
    separator = "| " + " | ".join(["---"] * col_count) + " |"
    body = ["| " + " | ".join(r) + " |" for r in padded[1:]]
    return "\n".join([header, separator, *body])


def _read_ooxml_raw_markup(content: bytes, prefix: str) -> str:
    """Concatenate internal OOXML markup to measure unoptimized structural token weight."""
    parts: list[str] = []
    with zipfile.ZipFile(io.BytesIO(content), mode="r") as archive:
        for info in archive.infolist():
            name = info.filename.lower()
            if name.startswith(prefix) and name.endswith(".xml"):
                parts.append(archive.read(info.filename).decode("utf-8", errors="ignore"))
    return "\n".join(parts)


def _extract_pdf(content: bytes) -> tuple[str, str]:
    raw_parts: list[str] = []
    md_pages: list[str] = []
    xhtml_flags = fitz.TEXTFLAGS_XHTML & ~fitz.TEXT_PRESERVE_IMAGES

    with fitz.open(stream=content, filetype="pdf") as doc:
        total_pages = len(doc)
        for idx, page in enumerate(doc, start=1):
            xhtml = page.get_text("xhtml", flags=xhtml_flags)
            # Strip any residual base64 image payloads so raw token savings reflect text/markup only.
            xhtml = re.sub(r"data:image/[^;\"']+;base64,[A-Za-z0-9+/=]+", "", xhtml)
            raw_parts.append(xhtml)
            blocks = page.get_text("blocks")
            # Sort top-to-bottom, then left-to-right for natural reading order.
            text_blocks = [
                b for b in sorted(blocks, key=lambda item: (round(item[1], 1), round(item[0], 1)))
                if len(b) >= 7 and b[6] == 0 and str(b[4]).strip()
            ]
            page_text = "\n\n".join(str(b[4]).strip() for b in text_blocks)
            if page_text:
                if total_pages > 1:
                    md_pages.append(f"## Page {idx}\n\n{page_text}")
                else:
                    md_pages.append(page_text)

    return "\n".join(raw_parts), "\n\n".join(md_pages)


def _iter_docx_blocks(document: DocxDocument):
    body = document.element.body
    for child in body.iterchildren():
        if isinstance(child, CT_P):
            yield DocxParagraph(child, document)
        elif isinstance(child, CT_Tbl):
            yield DocxTable(child, document)


def _extract_docx(content: bytes) -> tuple[str, str]:
    raw_markup = _read_ooxml_raw_markup(content, "word/")
    document = docx.Document(io.BytesIO(content))
    sections: list[str] = []

    for block in _iter_docx_blocks(document):
        if isinstance(block, DocxParagraph):
            text = block.text.strip()
            if not text:
                continue
            style_name = (block.style.name if block.style and block.style.name else "").lower()
            if style_name.startswith("heading"):
                level_match = re.search(r"(\d+)", style_name)
                level = min(6, max(1, int(level_match.group(1)))) if level_match else 2
                sections.append(f"{'#' * level} {text}")
            elif "list" in style_name or "bullet" in style_name:
                sections.append(f"- {text}")
            else:
                sections.append(text)
        elif isinstance(block, DocxTable):
            rows: list[list[str]] = []
            for row in block.rows:
                cells = [_escape_md_cell(cell.text) for cell in row.cells]
                if any(cells):
                    rows.append(cells)
            if rows:
                sections.append(_rows_to_markdown_table(rows))

    return raw_markup, "\n\n".join(sections)


def _extract_xlsx(content: bytes) -> tuple[str, str]:
    raw_markup = _read_ooxml_raw_markup(content, "xl/")
    workbook = openpyxl.load_workbook(io.BytesIO(content), data_only=True, read_only=True)
    sheet_sections: list[str] = []

    try:
        for sheet_name in workbook.sheetnames:
            ws = workbook[sheet_name]
            rows: list[list[str]] = []
            for row in ws.iter_rows(values_only=True):
                cells = [_escape_md_cell(v) for v in row]
                # Trim trailing empty cells while keeping internal alignment.
                while cells and cells[-1] == "":
                    cells.pop()
                if any(cells):
                    rows.append(cells)

            if rows:
                table_md = _rows_to_markdown_table(rows)
                sheet_sections.append(f"## {sheet_name}\n\n{table_md}")
    finally:
        workbook.close()

    return raw_markup, "\n\n".join(sheet_sections)


def _extract_pptx(content: bytes) -> tuple[str, str]:
    raw_markup = _read_ooxml_raw_markup(content, "ppt/")
    prs = Presentation(io.BytesIO(content))
    slide_sections: list[str] = []

    for idx, slide in enumerate(prs.slides, start=1):
        title_text = ""
        if slide.shapes.title and slide.shapes.title.has_text_frame:
            title_text = slide.shapes.title.text_frame.text.strip()

        heading = f"## Slide {idx}: {title_text}" if title_text else f"## Slide {idx}"
        items: list[str] = [heading]

        for shape in slide.shapes:
            if slide.shapes.title is not None and shape == slide.shapes.title:
                continue
            if shape.has_text_frame:
                for para in shape.text_frame.paragraphs:
                    text = para.text.strip()
                    if text:
                        prefix = "  " * min(para.level, 3) + "- " if para.level > 0 else ""
                        items.append(f"{prefix}{text}")
            elif shape.has_table:
                rows: list[list[str]] = []
                for row in shape.table.rows:
                    cells = [_escape_md_cell(cell.text) for cell in row.cells]
                    if any(cells):
                        rows.append(cells)
                if rows:
                    items.append(_rows_to_markdown_table(rows))

        if slide.has_notes_slide and slide.notes_slide.notes_text_frame:
            notes = slide.notes_slide.notes_text_frame.text.strip()
            if notes:
                items.append(f"> **Notes:** {notes}")

        if len(items) > 1 or title_text:
            slide_sections.append("\n\n".join(items))

    return raw_markup, "\n\n".join(slide_sections)


def extract_document(file_type: str, content: bytes) -> ExtractionResult:
    """Extract clean Markdown and compute raw vs. clean token savings with 0 AI tokens."""
    settings = get_settings()

    if file_type == "pdf":
        raw_text, markdown_raw = _extract_pdf(content)
    elif file_type == "docx":
        raw_text, markdown_raw = _extract_docx(content)
    elif file_type == "xlsx":
        raw_text, markdown_raw = _extract_xlsx(content)
    elif file_type == "pptx":
        raw_text, markdown_raw = _extract_pptx(content)
    else:
        raise ExtractionError(f"Unsupported extraction type: {file_type}", status_code=400)

    clean_markdown = normalize_markdown(markdown_raw)
    if not clean_markdown:
        raise ExtractionError(
            "No extractable text was found in this document (e.g. image-only scan)."
        )

    raw_baseline = raw_text if len(raw_text) >= len(clean_markdown) else clean_markdown
    raw_char_count = len(raw_baseline)
    clean_char_count = len(clean_markdown)

    raw_token_count = count_tokens(raw_baseline, settings.tiktoken_encoding)
    clean_token_count = count_tokens(clean_markdown, settings.tiktoken_encoding)
    estimated_tokens_saved = max(0, raw_token_count - clean_token_count)
    savings_percentage = (
        round((estimated_tokens_saved / raw_token_count) * 100, 1)
        if raw_token_count > 0
        else 0.0
    )

    return ExtractionResult(
        clean_markdown=clean_markdown,
        raw_char_count=raw_char_count,
        clean_char_count=clean_char_count,
        raw_token_count=raw_token_count,
        clean_token_count=clean_token_count,
        estimated_tokens_saved=estimated_tokens_saved,
        savings_percentage=savings_percentage,
    )
