"""Heading-aware Markdown chunking with token overlap using tiktoken."""

from dataclasses import dataclass
from functools import lru_cache
import re

import tiktoken

_HEADING_RE = re.compile(r"^(#{1,6}\s+.+)$", re.MULTILINE)


@dataclass(frozen=True)
class TextChunk:
    """Single document fragment sized for vector embedding and RAG retrieval."""

    chunk_index: int
    content: str
    token_count: int


@lru_cache(maxsize=4)
def _get_encoding(encoding_name: str) -> tiktoken.Encoding:
    return tiktoken.get_encoding(encoding_name)


def _count_tokens(text: str, encoding: tiktoken.Encoding) -> int:
    if not text:
        return 0
    return len(encoding.encode(text, disallowed_special=()))


def _split_long_block_by_tokens(
    text: str,
    chunk_size_tokens: int,
    overlap_tokens: int,
    encoding: tiktoken.Encoding,
) -> list[str]:
    """Split an oversized block using a token sliding window."""
    tokens = encoding.encode(text, disallowed_special=())
    if len(tokens) <= chunk_size_tokens:
        return [text.strip()] if text.strip() else []

    step = max(1, chunk_size_tokens - overlap_tokens)
    pieces: list[str] = []
    start = 0
    while start < len(tokens):
        window = tokens[start : start + chunk_size_tokens]
        decoded = encoding.decode(window).strip()
        if decoded:
            pieces.append(decoded)
        if start + chunk_size_tokens >= len(tokens):
            break
        start += step
    return pieces


def _tail_overlap_text(
    text: str,
    overlap_tokens: int,
    encoding: tiktoken.Encoding,
) -> str:
    """Extract up to overlap_tokens from the end of text, aligned to a word boundary."""
    if overlap_tokens <= 0 or not text:
        return ""
    tokens = encoding.encode(text, disallowed_special=())
    if len(tokens) <= overlap_tokens:
        return text.strip()

    tail = encoding.decode(tokens[-overlap_tokens:])
    # Avoid starting mid-word when decoded token cuts across a token boundary.
    first_space = tail.find(" ")
    if 0 < first_space < 20:
        tail = tail[first_space + 1 :]
    return tail.strip()


def _split_markdown_sections(markdown: str) -> list[str]:
    """Split Markdown by headings while keeping each heading attached to its body."""
    lines = markdown.split("\n")
    sections: list[str] = []
    current_lines: list[str] = []

    for line in lines:
        if _HEADING_RE.match(line.strip()) and current_lines:
            section = "\n".join(current_lines).strip()
            if section:
                sections.append(section)
            current_lines = [line]
        else:
            current_lines.append(line)

    tail = "\n".join(current_lines).strip()
    if tail:
        sections.append(tail)
    return sections


def chunk_markdown(
    markdown: str,
    chunk_size_tokens: int = 400,
    overlap_tokens: int = 50,
    encoding_name: str = "cl100k_base",
) -> list[TextChunk]:
    """Split clean Markdown into ~chunk_size_tokens fragments respecting headings and overlap."""
    cleaned = markdown.strip()
    if not cleaned:
        return []

    chunk_size = max(50, chunk_size_tokens)
    overlap = max(0, min(overlap_tokens, chunk_size // 2))
    encoding = _get_encoding(encoding_name)

    sections = _split_markdown_sections(cleaned)
    raw_chunks: list[str] = []

    for section in sections:
        paragraphs = [p.strip() for p in re.split(r"\n{2,}", section) if p.strip()]
        if not paragraphs:
            continue

        current_parts: list[str] = []
        current_tokens = 0

        for para in paragraphs:
            para_tokens = _count_tokens(para, encoding)

            if para_tokens > chunk_size:
                if current_parts:
                    raw_chunks.append("\n\n".join(current_parts))
                    current_parts = []
                    current_tokens = 0

                split_blocks = _split_long_block_by_tokens(
                    para, chunk_size, overlap, encoding
                )
                raw_chunks.extend(split_blocks)
                continue

            separator_cost = 2 if current_parts else 0
            if current_parts and (current_tokens + para_tokens + separator_cost > chunk_size):
                completed = "\n\n".join(current_parts)
                raw_chunks.append(completed)

                overlap_prefix = _tail_overlap_text(completed, overlap, encoding)
                if overlap_prefix and (
                    _count_tokens(overlap_prefix, encoding) + para_tokens + 2 <= chunk_size
                ):
                    current_parts = [overlap_prefix, para]
                    current_tokens = _count_tokens("\n\n".join(current_parts), encoding)
                else:
                    current_parts = [para]
                    current_tokens = para_tokens
            else:
                current_parts.append(para)
                current_tokens = _count_tokens("\n\n".join(current_parts), encoding)

        if current_parts:
            raw_chunks.append("\n\n".join(current_parts))

    result: list[TextChunk] = []
    for idx, content in enumerate(raw_chunks):
        text = content.strip()
        if not text:
            continue
        result.append(
            TextChunk(
                chunk_index=len(result),
                content=text,
                token_count=_count_tokens(text, encoding),
            )
        )
    return result
