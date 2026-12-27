"""Regex-based PII redaction before sending user text or chunks to external AI APIs."""

from dataclasses import dataclass
import re

_EMAIL_RE = re.compile(
    r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b"
)

# 13-19 digit payment cards grouped with optional spaces or hyphens.
_CARD_RE = re.compile(
    r"(?<!\d)(?:\d{4}[\s-]?){3}\d{1,7}(?!\d)"
)

# Common national IDs, SSNs, Venezuelan/LatAm CIs/RIFs, and labeled ID numbers.
_ID_RE = re.compile(
    r"(?:"
    r"\b[VEJGvejg]-\d{6,9}(?:-\d)?\b"
    r"|\b\d{3}-\d{2}-\d{4}\b"
    r"|\b(?:DNI|CI|C\.I\.|C[eé]dula|Pasaporte|Passport|NIF|RUC|CURP)\s*[:#-]?\s*[A-Z0-9-]{6,15}\b"
    r")",
    re.IGNORECASE,
)

# International (+58...) and local phone formats, avoiding dates like 2026-12-26.
_PHONE_RE = re.compile(
    r"(?:"
    r"\+\d{1,3}[\s.-]?(?:\(\d{1,4}\)|\d{2,4})(?:[\s.-]?\d{2,4}){2,3}"
    r"|(?:\(\d{3,4}\)|\b0\d{3})[\s.-]?\d{3}[\s.-]?\d{4}\b"
    r"|\b\d{3}[\s.-]\d{3}[\s.-]\d{4}\b"
    r")"
)


@dataclass(frozen=True)
class RedactionResult:
    """Masked text along with redaction count and detected PII categories."""

    redacted_text: str
    redactions_count: int
    categories: list[str]


def _replace_card(match: re.Match[str]) -> str:
    digits = re.sub(r"\D", "", match.group(0))
    if 13 <= len(digits) <= 19:
        return "[REDACTED_CARD]"
    return match.group(0)


def redact_pii_text(text: str) -> RedactionResult:
    """Mask emails, payment cards, IDs, and phone numbers in text."""
    if not text:
        return RedactionResult(redacted_text="", redactions_count=0, categories=[])

    current = text
    total_redactions = 0
    categories: list[str] = []

    current, email_hits = _EMAIL_RE.subn("[REDACTED_EMAIL]", current)
    if email_hits > 0:
        total_redactions += email_hits
        categories.append("email")

    card_hits = 0

    def _card_sub(m: re.Match[str]) -> str:
        nonlocal card_hits
        replacement = _replace_card(m)
        if replacement != m.group(0):
            card_hits += 1
        return replacement

    current = _CARD_RE.sub(_card_sub, current)
    if card_hits > 0:
        total_redactions += card_hits
        categories.append("card")

    current, id_hits = _ID_RE.subn("[REDACTED_ID]", current)
    if id_hits > 0:
        total_redactions += id_hits
        categories.append("id")

    current, phone_hits = _PHONE_RE.subn("[REDACTED_PHONE]", current)
    if phone_hits > 0:
        total_redactions += phone_hits
        categories.append("phone")

    return RedactionResult(
        redacted_text=current,
        redactions_count=total_redactions,
        categories=categories,
    )
