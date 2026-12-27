"use client";

import { useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { AlertCircle, FileUp, Loader2, ShieldAlert } from "lucide-react";

const ALLOWED_EXTENSIONS = [".pdf", ".docx", ".xlsx", ".pptx"];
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
        className={`group cursor-pointer rounded-2xl border-2 border-dashed p-8 text-center transition ${
          isDragging
            ? "border-slate-900 bg-slate-100"
            : "border-slate-300 bg-white hover:border-slate-400 hover:bg-slate-50/70"
        } ${isExtracting ? "pointer-events-none opacity-75" : ""}`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,.docx,.xlsx,.pptx"
          className="hidden"
          onChange={handleInputChange}
        />

        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-slate-700 transition group-hover:bg-slate-900 group-hover:text-white">
          {isExtracting ? (
            <Loader2 className="h-6 w-6 animate-spin" />
          ) : (
            <FileUp className="h-6 w-6" />
          )}
        </div>

        <p className="text-sm font-medium text-slate-900">
          {isExtracting
            ? "Validando magic bytes y extrayendo Markdown limpio..."
            : "Arrastra tu documento aquí o haz clic para seleccionarlo"}
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Soporta <span className="font-medium text-slate-700">PDF, DOCX, XLSX, PPTX</span> · Máximo 10 MB ·
          Verificación real de firma binaria y bloqueo de macros
        </p>
      </div>

      {displayedError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800"
        >
          {error ? (
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          )}
          <div>
            <p className="font-semibold">Archivo rechazado</p>
            <p className="mt-0.5 text-rose-700">{displayedError}</p>
          </div>
        </div>
      )}
    </div>
  );
}
