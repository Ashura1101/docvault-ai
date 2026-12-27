"use client";

import { useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { AlertCircle, FileUp, Loader2, ShieldAlert, ShieldCheck } from "lucide-react";

const ALLOWED_EXTENSIONS = [".pdf", ".docx", ".xlsx", ".pptx"];
const FORMAT_LABELS = ["PDF", "DOCX", "XLSX", "PPTX"];
const MAX_FILE_BYTES = 10 * 1024 * 1024;

interface FileDropzoneProps {
  isExtracting: boolean;
  error: string | null;
  onFileSelected: (file: File) => void;
}

export function FileDropzone({
  isExtracting,
  error,
  onFileSelected,
}: FileDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [clientWarning, setClientWarning] = useState<string | null>(null);

  function handleFile(file: File | undefined) {
    if (!file) return;
    setClientWarning(null);

    const lower = file.name.toLowerCase();
    const hasAllowedExt = ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext));
    if (!hasAllowedExt) {
      setClientWarning(
        "Formato no admitido. Solo se permiten archivos PDF, DOCX, XLSX o PPTX sin macros."
      );
      return;
    }

    if (file.size === 0) {
      setClientWarning("El archivo seleccionado está vacío.");
      return;
    }

    if (file.size > MAX_FILE_BYTES) {
      setClientWarning("El archivo supera el límite máximo permitido de 10 MB.");
      return;
    }

    onFileSelected(file);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragging(false);
    if (isExtracting) return;
    handleFile(event.dataTransfer.files?.[0]);
  }

  function handleInputChange(event: ChangeEvent<HTMLInputElement>) {
    handleFile(event.target.files?.[0]);
    event.target.value = "";
  }

  const displayedError = clientWarning ?? error;

  return (
    <div className="space-y-3">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!isExtracting) setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        onClick={() => !isExtracting && inputRef.current?.click()}
        className={`bg-vault-dots group relative cursor-pointer overflow-hidden rounded-2xl border border-dashed p-7 text-center shadow-obsidian transition sm:p-8 ${
          isDragging
            ? "border-emerald-400 bg-emerald-500/[0.08] ring-2 ring-emerald-500/20"
            : "border-white/15 bg-[#131318] hover:border-emerald-500/45 hover:bg-[#16161D]"
        } ${isExtracting ? "pointer-events-none opacity-85" : ""}`}
      >
        {isExtracting && (
          <div className="absolute inset-x-0 top-0 h-1 overflow-hidden bg-white/5">
            <div className="h-full w-2/5 animate-indeterminate rounded-full bg-emerald-400" />
          </div>
        )}

        <input
          ref={inputRef}
          type="file"
          accept=".pdf,.docx,.xlsx,.pptx"
          className="hidden"
          onChange={handleInputChange}
        />

        <div className="mx-auto mb-3.5 flex h-12 w-12 items-center justify-center rounded-xl border border-white/10 bg-[#0B0B0E] text-zinc-300 shadow-obsidian transition group-hover:border-emerald-500/40 group-hover:bg-emerald-500/15 group-hover:text-emerald-300">
          {isExtracting ? (
            <Loader2 className="h-5 w-5 animate-spin text-emerald-400" />
          ) : (
            <FileUp className="h-5 w-5" />
          )}
        </div>

        <p className="text-sm font-semibold tracking-tight text-zinc-100">
          {isExtracting
            ? "Validando magic bytes y extrayendo Markdown limpio..."
            : "Arrastra tu documento aquí o haz clic para seleccionarlo"}
        </p>

        <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
          {FORMAT_LABELS.map((fmt) => (
            <span
              key={fmt}
              className="rounded-md border border-white/10 bg-[#0B0B0E] px-2 py-0.5 font-mono text-[10px] font-semibold text-zinc-300"
            >
              {fmt}
            </span>
          ))}
        </div>

        <p className="mt-3 inline-flex flex-wrap items-center justify-center gap-1.5 text-[11px] text-zinc-400">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
          <span>Máximo 10 MB · Verificación real de firma binaria y bloqueo de macros VBA</span>
        </p>
      </div>

      {displayedError && (
        <div
          role="alert"
          className="animate-fade-in flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200 shadow-obsidian"
        >
          {error ? (
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          )}
          <div>
            <p className="font-semibold text-rose-100">Archivo rechazado</p>
            <p className="mt-0.5 text-rose-300">{displayedError}</p>
          </div>
        </div>
      )}
    </div>
  );
}
