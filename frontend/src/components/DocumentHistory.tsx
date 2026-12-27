"use client";

import { FileSpreadsheet, FileText, Presentation, Trash2 } from "lucide-react";

import type { DocumentSummary } from "@/lib/types";

interface DocumentHistoryProps {
  documents: DocumentSummary[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
}

function FileIcon({ fileType }: { fileType: DocumentSummary["file_type"] }) {
  if (fileType === "xlsx") return <FileSpreadsheet className="h-4 w-4 text-emerald-600" />;
  if (fileType === "pptx") return <Presentation className="h-4 w-4 text-amber-600" />;
  return <FileText className="h-4 w-4 text-blue-600" />;
}

export function DocumentHistory({
  documents,
  selectedId,
  onSelect,
  onDelete,
}: DocumentHistoryProps) {
  return (
    <aside className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-slate-900">Historial privado</h2>
        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
          {documents.length}
        </span>
      </div>

      {documents.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500">
          Aún no has extraído documentos. Sube un archivo para comenzar.
        </p>
      ) : (
        <ul className="space-y-2">
          {documents.map((doc) => {
            const isSelected = doc.id === selectedId;
            return (
              <li
                key={doc.id}
                className={`group flex items-center justify-between gap-2 rounded-xl border p-2.5 transition ${
                  isSelected
                    ? "border-slate-900 bg-slate-50"
                    : "border-slate-200 bg-white hover:border-slate-300"
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelect(doc.id)}
                  className="flex min-w-0 flex-1 items-start gap-2.5 text-left"
                >
                  <div className="mt-0.5 shrink-0">
                    <FileIcon fileType={doc.file_type} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-slate-900">
                      {doc.filename}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      -{doc.estimated_tokens_saved.toLocaleString()} tokens ({doc.savings_percentage}%)
                    </p>
                    <span
                      className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-medium ${
                        doc.is_indexed
                          ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {doc.is_indexed ? `RAG: ${doc.chunks_count} fragmentos` : "Sin indexar"}
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  title="Eliminar documento"
                  onClick={() => onDelete(doc.id)}
                  className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </aside>
  );
}
