"""Offline zero-token extractor CLI/GUI for local PDF/DOCX/XLSX/PPTX files (no 10 MB cap)."""

from __future__ import annotations

import argparse
from datetime import datetime
import os
from pathlib import Path
import subprocess
import sys

_ROOT_DIR = Path(__file__).resolve().parents[1]
_BACKEND_DIR = _ROOT_DIR / "backend"

# Ensure backend app modules can be imported cleanly without requiring a server .env file.
if str(_BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(_BACKEND_DIR))
os.environ.setdefault(
    "JWT_SECRET_KEY",
    "local-offline-cli-placeholder-key-not-used-for-auth",
)

from app.services.extractor import ExtractionError, ExtractionResult, extract_document  # noqa: E402

SUPPORTED_EXTENSIONS = {".pdf", ".docx", ".xlsx", ".pptx"}
ZIP_MAGIC = b"PK\x03\x04"
PDF_MAGIC = b"%PDF-"
MAX_CLIPBOARD_CHARS = 500_000
LARGE_CONTEXT_WARNING_TOKENS = 100_000


def _format_bytes(size: int) -> str:
    if size < 1024:
        return f"{size} B"
    if size < 1024 * 1024:
        return f"{size / 1024:.1f} KB"
    return f"{size / (1024 * 1024):.2f} MB"


def _copy_file_to_windows_clipboard(md_path: Path) -> bool:
    if sys.platform != "win32":
        return False
    try:
        escaped = str(md_path).replace("'", "''")
        subprocess.run(
            [
                "powershell",
                "-NoProfile",
                "-Command",
                f"Get-Content -Raw -Encoding UTF8 -LiteralPath '{escaped}' | Set-Clipboard",
            ],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        return True
    except Exception:
        return False


def _pick_files_dialog() -> list[Path]:
    try:
        import tkinter as tk
        from tkinter import filedialog
    except Exception:
        return []

    root = tk.Tk()
    root.withdraw()
    root.attributes("-topmost", True)
    selected = filedialog.askopenfilenames(
        title="DocVault AI — Selecciona PDF, DOCX, XLSX o PPTX (sin límite de 10 MB)",
        filetypes=[
            ("Documentos compatibles", "*.pdf *.docx *.xlsx *.pptx"),
            ("PDF", "*.pdf"),
            ("Word", "*.docx"),
            ("Excel", "*.xlsx"),
            ("PowerPoint", "*.pptx"),
        ],
    )
    root.destroy()
    return [Path(p) for p in selected]


def _validate_local_file(path: Path) -> tuple[str, bytes]:
    if not path.is_file():
        raise ValueError(f"El archivo no existe: {path}")

    ext = path.suffix.lower()
    if ext not in SUPPORTED_EXTENSIONS:
        raise ValueError(
            f"Formato no soportado '{ext}'. Usa PDF, DOCX, XLSX o PPTX."
        )

    content = path.read_bytes()
    if not content:
        raise ValueError("El archivo está vacío.")

    file_type = ext.lstrip(".")
    if file_type == "pdf" and not content.startswith(PDF_MAGIC):
        raise ValueError("Firma inválida: el archivo no es un PDF real (%PDF-).")
    if file_type != "pdf" and not content.startswith(ZIP_MAGIC):
        raise ValueError(f"Firma inválida: el archivo no es un {file_type.upper()} válido.")

    return file_type, content


def _extract_one(input_path: Path) -> tuple[int, ExtractionResult]:
    file_type, content = _validate_local_file(input_path)
    return len(content), extract_document(file_type, content)


def _choose_multi_mode(file_count: int, combine_flag: bool, separate_flag: bool) -> bool:
    """Return True for combined output, False for separate .md files."""
    if combine_flag:
        return True
    if separate_flag:
        return False
    if not sys.stdin or not sys.stdin.isatty():
        return True

    print(f"\nHas seleccionado {file_count} archivos. ¿Cómo deseas guardar el Markdown?")
    print("  [1] Un único archivo .md combinado (recomendado para subir juntos a una IA)")
    print("  [2] Archivos .md separados (uno por documento)")
    while True:
        choice = input("Elige una opción [1]: ").strip()
        if choice in ("", "1"):
            return True
        if choice == "2":
            return False
        print("Opción inválida. Escribe 1 o 2.")


def _resolve_combined_output_path(target_dir: Path, doc_count: int) -> Path:
    base_name = f"DocVault_Combinado_{doc_count}_archivos"
    candidate = target_dir / f"{base_name}.md"
    if not candidate.exists():
        return candidate
    stamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    return target_dir / f"{base_name}_{stamp}.md"


def process_separate(
    paths: list[Path],
    out_dir: Path | None = None,
    no_clipboard: bool = False,
) -> int:
    failures = 0
    copy_single = (len(paths) == 1) and (not no_clipboard)

    for input_path in paths:
        try:
            size_bytes, result = _extract_one(input_path)
            target_dir = out_dir if out_dir is not None else input_path.parent
            target_dir.mkdir(parents=True, exist_ok=True)
            output_path = target_dir / f"{input_path.stem}.md"
            output_path.write_text(result.clean_markdown, encoding="utf-8")

            print(f"\n[OK] {input_path.name} ({_format_bytes(size_bytes)})")
            print(f"     Markdown generado : {output_path}")
            print(
                f"     Tokens limpios    : {result.clean_token_count:,} "
                f"(Bruto: {result.raw_token_count:,})"
            )
            print(
                f"     Tokens ahorrados  : {result.estimated_tokens_saved:,} "
                f"(-{result.savings_percentage}%)"
            )

            if copy_single and _copy_file_to_windows_clipboard(output_path):
                print("     Portapapeles      : Copiado automáticamente (listo para Ctrl+V)")
        except (ValueError, ExtractionError) as exc:
            failures += 1
            print(f"\n[ERROR] {input_path.name}: {exc}")
        except Exception as exc:
            failures += 1
            print(f"\n[ERROR] {input_path.name}: Error inesperado ({exc})")

    return failures


def process_combined(
    paths: list[Path],
    out_dir: Path | None = None,
    no_clipboard: bool = False,
) -> int:
    failures = 0
    extracted_items: list[tuple[Path, int, ExtractionResult]] = []

    for input_path in paths:
        try:
            size_bytes, result = _extract_one(input_path)
            extracted_items.append((input_path, size_bytes, result))
            print(
                f"[OK] {input_path.name} ({_format_bytes(size_bytes)}) -> "
                f"{result.clean_token_count:,} tokens limpios "
                f"(-{result.savings_percentage}%)"
            )
        except (ValueError, ExtractionError) as exc:
            failures += 1
            print(f"[ERROR] {input_path.name}: {exc}")
        except Exception as exc:
            failures += 1
            print(f"[ERROR] {input_path.name}: Error inesperado ({exc})")

    if not extracted_items:
        return failures or 1

    total_bytes = sum(item[1] for item in extracted_items)
    total_clean_tokens = sum(item[2].clean_token_count for item in extracted_items)
    total_raw_tokens = sum(item[2].raw_token_count for item in extracted_items)
    total_saved = max(0, total_raw_tokens - total_clean_tokens)
    savings_pct = (
        round((total_saved / total_raw_tokens) * 100, 1)
        if total_raw_tokens > 0
        else 0.0
    )

    toc_lines = [
        f"{idx}. `{path.name}` — {res.clean_token_count:,} tokens limpios"
        for idx, (path, _, res) in enumerate(extracted_items, start=1)
    ]
    sections = [
        f"## Documento {idx}: {path.name}\n\n{res.clean_markdown}"
        for idx, (path, _, res) in enumerate(extracted_items, start=1)
    ]

    combined_markdown = (
        f"# DocVault AI — Paquete Combinado ({len(extracted_items)} documentos)\n\n"
        f"- **Tokens limpios totales:** {total_clean_tokens:,}\n"
        f"- **Tokens brutos totales:** {total_raw_tokens:,}\n"
        f"- **Tokens ahorrados:** {total_saved:,} (-{savings_pct}%)\n\n"
        f"### Índice de documentos\n"
        + "\n".join(toc_lines)
        + "\n\n---\n\n"
        + "\n\n---\n\n".join(sections)
        + "\n"
    )

    target_dir = out_dir if out_dir is not None else extracted_items[0][0].parent
    target_dir.mkdir(parents=True, exist_ok=True)
    output_path = _resolve_combined_output_path(target_dir, len(extracted_items))
    output_path.write_text(combined_markdown, encoding="utf-8")

    print("\n============================================================")
    print(f"[RESUMEN COMBINADO] {len(extracted_items)} documentos ({_format_bytes(total_bytes)})")
    print(f"  Archivo único   : {output_path}")
    print(f"  Tokens limpios  : {total_clean_tokens:,} (Bruto: {total_raw_tokens:,})")
    print(f"  Tokens ahorrados: {total_saved:,} (-{savings_pct}%)")

    if total_clean_tokens > LARGE_CONTEXT_WARNING_TOKENS:
        print(
            "  [AVISO] Supera ~100k tokens; para preguntas puntuales conviene dividirlo "
            "o usar Chat RAG Privado."
        )

    if not no_clipboard:
        if len(combined_markdown) <= MAX_CLIPBOARD_CHARS:
            if _copy_file_to_windows_clipboard(output_path):
                print("  Portapapeles    : Copiado automáticamente (listo para Ctrl+V)")
        else:
            print(
                "  Portapapeles    : Archivo muy largo para portapapeles; "
                "adjunta el .md directamente a tu IA."
            )

    return failures


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Extractor local 0-Tokens de DocVault AI (sin servidor ni límite de 10 MB)."
    )
    parser.add_argument(
        "files",
        nargs="*",
        help="Rutas de archivos PDF, DOCX, XLSX o PPTX. Si se omite, abre el selector de archivos.",
    )
    parser.add_argument(
        "--out-dir",
        type=Path,
        default=None,
        help="Carpeta opcional donde guardar los archivos .md generados.",
    )
    mode_group = parser.add_mutually_exclusive_group()
    mode_group.add_argument(
        "--combine",
        action="store_true",
        help="Combinar múltiples archivos en un único .md con índice.",
    )
    mode_group.add_argument(
        "--separate",
        action="store_true",
        help="Guardar un archivo .md separado por cada documento.",
    )
    parser.add_argument(
        "--no-clipboard",
        action="store_true",
        help="No copiar automáticamente al portapapeles.",
    )
    args = parser.parse_args(argv)

    paths = [Path(p) for p in args.files] if args.files else _pick_files_dialog()
    if not paths:
        print("No se seleccionó ningún archivo.")
        return 0

    if len(paths) == 1:
        failures = process_separate(paths, out_dir=args.out_dir, no_clipboard=args.no_clipboard)
    else:
        combine = _choose_multi_mode(len(paths), args.combine, args.separate)
        if combine:
            failures = process_combined(
                paths, out_dir=args.out_dir, no_clipboard=args.no_clipboard
            )
        else:
            failures = process_separate(
                paths, out_dir=args.out_dir, no_clipboard=args.no_clipboard
            )

    return 1 if failures else 0


if __name__ == "__main__":
    raise SystemExit(main())
