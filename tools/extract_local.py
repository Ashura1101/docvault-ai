"""Offline zero-token extractor CLI/GUI for local PDF/DOCX/XLSX/PPTX files (no 10 MB cap)."""

from __future__ import annotations

import argparse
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

from app.services.extractor import ExtractionError, extract_document  # noqa: E402

SUPPORTED_EXTENSIONS = {".pdf", ".docx", ".xlsx", ".pptx"}
ZIP_MAGIC = b"PK\x03\x04"
PDF_MAGIC = b"%PDF-"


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


def process_file(
    input_path: Path,
    out_dir: Path | None = None,
    copy_to_clipboard: bool = False,
) -> Path:
    file_type, content = _validate_local_file(input_path)
    result = extract_document(file_type, content)

    target_dir = out_dir if out_dir is not None else input_path.parent
    target_dir.mkdir(parents=True, exist_ok=True)
    output_path = target_dir / f"{input_path.stem}.md"
    output_path.write_text(result.clean_markdown, encoding="utf-8")

    print(f"\n[OK] {input_path.name} ({_format_bytes(len(content))})")
    print(f"     Markdown generado : {output_path}")
    print(
        f"     Tokens limpios    : {result.clean_token_count:,} "
        f"(Bruto: {result.raw_token_count:,})"
    )
    print(
        f"     Tokens ahorrados  : {result.estimated_tokens_saved:,} "
        f"(-{result.savings_percentage}%)"
    )

    if copy_to_clipboard and _copy_file_to_windows_clipboard(output_path):
        print("     Portapapeles      : Copiado automáticamente (listo para Ctrl+V)")

    return output_path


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
    parser.add_argument(
        "--no-clipboard",
        action="store_true",
        help="No copiar automáticamente al portapapeles cuando se procesa un único archivo.",
    )
    args = parser.parse_args(argv)

    paths = [Path(p) for p in args.files] if args.files else _pick_files_dialog()
    if not paths:
        print("No se seleccionó ningún archivo.")
        return 0

    failures = 0
    copy_single = (len(paths) == 1) and (not args.no_clipboard)
    for path in paths:
        try:
            process_file(path, out_dir=args.out_dir, copy_to_clipboard=copy_single)
        except (ValueError, ExtractionError) as exc:
            failures += 1
            print(f"\n[ERROR] {path.name}: {exc}")
        except Exception as exc:
            failures += 1
            print(f"\n[ERROR] {path.name}: Error inesperado ({exc})")

    return 1 if failures else 0


if __name__ == "__main__":
    raise SystemExit(main())
