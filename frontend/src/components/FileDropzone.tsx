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
        className={`bg-editorial-grid-light group relative cursor-pointer overflow-hidden rounded-2xl border border-dashed p-7 text-center shadow-editorial transition sm:p-8 ${
          isDragging
            ? "border-zinc-950 bg-zinc-100/90 ring-2 ring-zinc-950/10"
            : "border-zinc-300 bg-white hover:border-zinc-400 hover:bg-zinc-50/70"
        } ${isExtracting ? "pointer-events-none opacity-85" : ""}`}
      >
        {isExtracting && (
          <div className="absolute inset-x-0 top-0 h-1 overflow-hidden bg-zinc-100">
            <div className="h-full w-2/5 animate-indeterminate rounded-full bg-[#09090B]" />
          </div>
        )}

        <input
          ref={inputRef}
          type="file"
          accept=".pdf,.docx,.xlsx,.pptx"
          className="hidden"
          onChange={handleInputChange}
        />

        <div className="mx-auto mb-3.5 flex h-12 w-12 items-center justify-center rounded-xl border border-zinc-200 bg-white text-zinc-700 shadow-editorial transition group-hover:border-zinc-950 group-hover:bg-[#09090B] group-hover:text-white">
          {isExtracting ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : (
            <FileUp className="h-5 w-5" />
          )}
        </div>

        <p className="text-sm font-semibold tracking-tight text-zinc-950">
          {isExtracting
            ? "Validando magic bytes y extrayendo Markdown limpio..."
            : "Arrastra tu documento aquí o haz clic para seleccionarlo"}
        </p>

        <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
          {FORMAT_LABELS.map((fmt) => (
            <span
              key={fmt}
              className="rounded-md border border-zinc-200 bg-white px-2 py-0.5 font-mono text-[10px] font-semibold text-zinc-700 shadow-sm"
            >
              {fmt}
            </span>
          ))}
        </div>

        <p className="mt-3 inline-flex flex-wrap items-center justify-center gap-1.5 text-[11px] text-zinc-500">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
          <span>Máximo 10 MB · Verificación real de firma binaria y bloqueo de macros VBA</span>
        </p>
      </div>

      {displayedError && (
        <div
          role="alert"
          className="animate-fade-in flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800 shadow-editorial"
        >
          {error ? (
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          )}
          <div>
            <p className="font-semibold text-rose-950">Archivo rechazado</p>
            <p className="mt-0.5 text-rose-700">{displayedError}</p>
          </div>
        </div>
      )}
    </div>
  );
}
