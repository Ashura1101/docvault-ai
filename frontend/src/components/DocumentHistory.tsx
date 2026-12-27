"use client";

import { useState } from "react";
import {
  FileSpreadsheet,
  FileText,
  Presentation,
  Search,
  Trash2,
  X,
} from "lucide-react";

import type { DocumentSummary } from "@/lib/types";

interface DocumentHistoryProps {
  documents: DocumentSummary[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
}

function FileIconBadge({ fileType }: { fileType: DocumentSummary["file_type"] }) {
  if (fileType === "xlsx") {
    return (
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700">
        <FileSpreadsheet className="h-4 w-4" />
      </span>
    );
  }
  if (fileType === "pptx") {
    return (
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-amber-200 bg-amber-50 text-amber-700">
        <Presentation className="h-4 w-4" />
      </span>
    );
  }
  if (fileType === "pdf") {
    return (
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-700">
        <FileText className="h-4 w-4" />
      </span>
    );
  }
  return (
    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-blue-200 bg-blue-50 text-blue-700">
      <FileText className="h-4 w-4" />
    </span>
  );
}

export function DocumentHistory({
  documents,
  selectedId,
  onSelect,
  onDelete,
}: DocumentHistoryProps) {
  const [query, setQuery] = useState("");

  const normalizedQuery = query.trim().toLowerCase();
  const filteredDocs = normalizedQuery
    ? documents.filter((doc) =>
        doc.filename.toLowerCase().includes(normalizedQuery)
      )
    : documents;
  const indexedCount = documents.filter((doc) => doc.is_indexed).length;

  return (
    <aside className="rounded-2xl border border-zinc-200/90 bg-white p-4 shadow-editorial">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold tracking-tight text-zinc-950">
            Bóveda privada
          </h2>
          <p className="font-mono text-[10px] tabular-nums text-zinc-500">
            {indexedCount} de {documents.length} indexados en pgvector
          </p>
        </div>
        <span className="rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-0.5 font-mono text-xs font-semibold tabular-nums text-zinc-700">
          {documents.length}
        </span>
      </div>

      {documents.length > 0 && (
        <div className="relative mb-3">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-zinc-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filtrar documentos..."
            aria-label="Filtrar documentos por nombre"
            className="w-full rounded-xl border border-zinc-200 bg-zinc-50/70 py-1.5 pl-8 pr-8 text-xs text-zinc-900 outline-none transition placeholder:text-zinc-400 focus:border-zinc-950 focus:bg-white"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Limpiar filtro"
              className="absolute right-2 top-1.5 rounded p-0.5 text-zinc-400 hover:text-zinc-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}

      {documents.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-200 bg-zinc-50/50 p-5 text-center">
          <p className="text-xs font-medium text-zinc-700">
            Tu bóveda está vacía
          </p>
          <p className="mt-1 text-[11px] text-zinc-500">
            Sube un archivo PDF, DOCX, XLSX o PPTX para comenzar.
          </p>
        </div>
      ) : filteredDocs.length === 0 ? (
        <p className="rounded-xl border border-dashed border-zinc-200 p-4 text-center text-xs text-zinc-500">
          No hay coincidencias para &ldquo;{query}&rdquo;.
        </p>
      ) : (
        <ul className="editorial-scroll max-h-[540px] space-y-2 overflow-y-auto pr-0.5">
          {filteredDocs.map((doc) => {
            const isSelected = doc.id === selectedId;
            return (
              <li
                key={doc.id}
                className={`group flex items-start justify-between gap-2 rounded-xl border p-2.5 transition ${
                  isSelected
                    ? "border-zinc-950 bg-zinc-50/90 shadow-editorial"
                    : "border-zinc-200/80 bg-white hover:border-zinc-300 hover:bg-zinc-50/50"
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelect(doc.id)}
                  className="flex min-w-0 flex-1 items-start gap-2.5 text-left"
                >
                  <FileIconBadge fileType={doc.file_type} />
                  <div className="min-w-0 flex-1">
                    <p
                      className="truncate text-xs font-semibold tracking-tight text-zinc-950"
                      title={doc.filename}
                    >
                      {doc.filename}
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] tabular-nums text-zinc-500">
                      -{doc.estimated_tokens_saved.toLocaleString()} tokens (
                      {doc.savings_percentage}%)
                    </p>
                    <div className="mt-1.5 flex items-center gap-1.5">
                      <span
                        className={`inline-block rounded-full px-2 py-0.5 font-mono text-[10px] font-medium ${
                          doc.is_indexed
                            ? "border border-emerald-200 bg-emerald-50 text-emerald-700"
                            : "border border-zinc-200 bg-zinc-100 text-zinc-600"
                        }`}
                      >
                        {doc.is_indexed
                          ? `RAG · ${doc.chunks_count} frag.`
                          : "Sin indexar"}
                      </span>
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  title="Eliminar documento"
                  onClick={() => onDelete(doc.id)}
                  className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-rose-50 hover:text-rose-600"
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
