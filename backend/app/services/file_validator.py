"""Strict document file validation: magic bytes, size limits, integrity, and macro rejection."""

from dataclasses import dataclass
import io
from pathlib import PurePosixPath, PureWindowsPath
import re
import zipfile

import pymupdf as fitz

from app.core.config import get_settings

ALLOWED_EXTENSIONS = {".pdf", ".docx", ".xlsx", ".pptx"}
BLOCKED_MACRO_EXTENSIONS = {".docm", ".xlsm", ".pptm", ".dotm", ".xltm", ".potm"}

MIME_TYPES = {
    "pdf": "application/pdf",
    "docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
}

OOXML_REQUIRED_ENTRIES = {
    "docx": "word/document.xml",
    "xlsx": "xl/workbook.xml",
    "pptx": "ppt/presentation.xml",
}

ZIP_MAGIC = b"PK\x03\x04"
PDF_MAGIC = b"%PDF-"
MAX_ZIP_ENTRIES = 2000
MAX_ZIP_UNCOMPRESSED_BYTES = 100 * 1024 * 1024  # 100 MB decompression cap
_PDF_DANGEROUS_PATTERN = re.compile(rb"/(?:JavaScript|JS|Launch)(?=[\s/<(\[])")


class FileValidationError(Exception):
    """Raised when an uploaded file fails security, format, or integrity checks."""

    def __init__(self, message: str, status_code: int = 400) -> None:
        super().__init__(message)
        self.message = message
        self.status_code = status_code


@dataclass(frozen=True)
class ValidatedFile:
    """Verified file payload ready for deterministic extraction."""

    filename: str
    file_type: str
    mime_type: str
    size_bytes: int
    content: bytes


def _sanitize_filename(raw_filename: str | None) -> str:
    """Strip any directory traversal segments and unsafe control characters."""
    if not raw_filename:
        return "document"
    name = PureWindowsPath(raw_filename).name
    name = PurePosixPath(name).name
    cleaned = re.sub(r"[\x00-\x1f\x7f]", "", name).strip()
    return cleaned or "document"


def _validate_pdf(content: bytes) -> None:
    """Validate PDF magic bytes, structural integrity, and absence of active scripts."""
    if not content.startswith(PDF_MAGIC):
        raise FileValidationError(
            "Invalid PDF signature: file content does not match PDF magic bytes (%PDF-)."
        )

    try:
        with fitz.open(stream=content, filetype="pdf") as doc:
            if doc.is_encrypted or doc.needs_pass:
                raise FileValidationError(
                    "Encrypted or password-protected PDFs are not supported."
                )
            if len(doc) == 0:
                raise FileValidationError("The PDF file contains no pages.")

            # Verify first page can be parsed and scan PDF object dictionary for embedded scripts.
            _ = doc[0].get_text("text")
            xref_limit = min(doc.xref_length(), 5000)
            for xref in range(1, xref_limit):
                obj_str = doc.xref_object(xref, compressed=False)
                if obj_str and _PDF_DANGEROUS_PATTERN.search(obj_str.encode("latin-1", "ignore")):
                    raise FileValidationError(
                        "Rejected PDF: embedded JavaScript or Launch actions are not permitted."
                    )
    except FileValidationError:
        raise
    except Exception as exc:
        raise FileValidationError(f"Corrupted or unreadable PDF file: {exc}") from exc


def _validate_ooxml(content: bytes, expected_type: str) -> None:
    """Validate OOXML ZIP magic bytes, zip-bomb bounds, subtype XML, and macro absence."""
    if not content.startswith(ZIP_MAGIC):
        raise FileValidationError(
            f"Invalid {expected_type.upper()} signature: expected OOXML ZIP magic bytes."
        )

    try:
        with zipfile.ZipFile(io.BytesIO(content), mode="r") as archive:
            infos = archive.infolist()
            if not infos:
                raise FileValidationError("Corrupted OOXML archive: archive is empty.")
            if len(infos) > MAX_ZIP_ENTRIES:
                raise FileValidationError(
                    "Rejected archive: exceeds maximum allowed internal file entries."
                )

            total_uncompressed = 0
            names_lower: set[str] = set()
            for info in infos:
                total_uncompressed += max(0, info.file_size)
                if total_uncompressed > MAX_ZIP_UNCOMPRESSED_BYTES:
                    raise FileValidationError(
                        "Rejected archive: uncompressed content exceeds safety limit."
                    )
                lower_name = info.filename.lower().lstrip("./")
                names_lower.add(lower_name)

                if (
                    lower_name.endswith("vbaproject.bin")
                    or "/macrosheets/" in lower_name
                    or "/dialogsheets/" in lower_name
                    or lower_name.startswith("macros/")
                ):
                    raise FileValidationError(
                        "Rejected document: VBA macros or active macro sheets are not permitted."
                    )

            if "[content_types].xml" not in names_lower:
                raise FileValidationError(
                    "Corrupted or non-OOXML archive: missing [Content_Types].xml."
                )

            content_types_bytes = archive.read("[Content_Types].xml")
            content_types_lower = content_types_bytes.decode("utf-8", errors="ignore").lower()
            if "vbaproject" in content_types_lower or "macroenabled" in content_types_lower:
                raise FileValidationError(
                    "Rejected document: macro-enabled content types are not permitted."
                )

            required_entry = OOXML_REQUIRED_ENTRIES[expected_type]
            if required_entry not in names_lower:
                raise FileValidationError(
                    f"File content does not match .{expected_type} format "
                    f"(missing '{required_entry}')."
                )
    except FileValidationError:
        raise
    except (zipfile.BadZipFile, RuntimeError, ValueError) as exc:
        raise FileValidationError(f"Corrupted {expected_type.upper()} archive: {exc}") from exc


def validate_uploaded_file(filename: str | None, content: bytes) -> ValidatedFile:
    """Validate uploaded file extension, size limit, magic bytes, integrity, and macro safety."""
    settings = get_settings()
    safe_name = _sanitize_filename(filename)
    ext = PurePosixPath(safe_name.lower()).suffix

    if ext in BLOCKED_MACRO_EXTENSIONS:
        raise FileValidationError(
            f"Macro-enabled format '{ext}' is blocked for security reasons."
        )
    if ext not in ALLOWED_EXTENSIONS:
        raise FileValidationError(
            "Unsupported file extension. Allowed formats: PDF, DOCX, XLSX, PPTX."
        )

    size_bytes = len(content)
    if size_bytes == 0:
        raise FileValidationError("Uploaded file is empty.")
    if size_bytes > settings.max_file_size_bytes:
        max_mb = settings.max_file_size_bytes // (1024 * 1024)
        raise FileValidationError(
            f"File exceeds the maximum allowed size of {max_mb} MB.",
            status_code=413,
        )

    file_type = ext.lstrip(".")
    if file_type == "pdf":
        _validate_pdf(content)
    else:
        _validate_ooxml(content, file_type)

    return ValidatedFile(
        filename=safe_name,
        file_type=file_type,
        mime_type=MIME_TYPES[file_type],
        size_bytes=size_bytes,
        content=content,
    )
