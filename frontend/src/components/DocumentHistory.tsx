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
  variant?: "sidebar" | "card";
}

function FileIconBadge({ fileType }: { fileType: DocumentSummary["file_type"] }) {
  if (fileType === "xlsx") {
    return (
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-emerald-500/20 bg-emerald-500/10 text-emerald-400">
        <FileSpreadsheet className="h-4 w-4" />
      </span>
    );
  }
  if (fileType === "pptx") {
    return (
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-amber-500/20 bg-amber-500/10 text-amber-400">
        <Presentation className="h-4 w-4" />
      </span>
    );
  }
  if (fileType === "pdf") {
    return (
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-rose-500/20 bg-rose-500/10 text-rose-400">
        <FileText className="h-4 w-4" />
      </span>
    );
  }
  return (
    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-sky-500/20 bg-sky-500/10 text-sky-400">
      <FileText className="h-4 w-4" />
    </span>
  );
}

export function DocumentHistory({
  documents,
  selectedId,
  onSelect,
  onDelete,
  variant = "card",
}: DocumentHistoryProps) {
  const [query, setQuery] = useState("");

  const normalizedQuery = query.trim().toLowerCase();
  const filteredDocs = normalizedQuery
    ? documents.filter((doc) =>
        doc.filename.toLowerCase().includes(normalizedQuery)
      )
    : documents;
  const indexedCount = documents.filter((doc) => doc.is_indexed).length;

  const isSidebar = variant === "sidebar";

  return (
    <aside
      className={
        isSidebar
          ? "flex h-full min-h-0 flex-col"
          : "rounded-2xl border border-white/[0.08] bg-[#131318] p-4 shadow-obsidian"
      }
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
            Bóveda privada
          </h2>
          <p className="font-mono text-[10px] tabular-nums text-zinc-500">
            {indexedCount} de {documents.length} indexados en pgvector
          </p>
        </div>
        <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-zinc-300">
          {documents.length}
        </span>
      </div>

      {documents.length > 0 && (
        <div className="relative mb-3">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-zinc-500" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filtrar documentos..."
            aria-label="Filtrar documentos por nombre"
            className="w-full rounded-xl border border-white/[0.08] bg-[#0B0B0E] py-1.5 pl-8 pr-8 text-xs text-zinc-200 outline-none transition placeholder:text-zinc-500 focus:border-emerald-500/50"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Limpiar filtro"
              className="absolute right-2 top-1.5 rounded p-0.5 text-zinc-500 hover:text-zinc-300"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}

      {documents.length === 0 ? (
        <div className="rounded-xl border border-dashed border-white/10 bg-[#0B0B0E]/60 p-5 text-center">
          <p className="text-xs font-medium text-zinc-300">
            Tu bóveda está vacía
          </p>
          <p className="mt-1 text-[11px] text-zinc-500">
            Sube un archivo PDF, DOCX, XLSX o PPTX para comenzar.
          </p>
        </div>
      ) : filteredDocs.length === 0 ? (
        <p className="rounded-xl border border-dashed border-white/10 p-4 text-center text-xs text-zinc-500">
          No hay coincidencias para &ldquo;{query}&rdquo;.
        </p>
      ) : (
        <ul
          className={`editorial-scroll space-y-2 overflow-y-auto pr-0.5 ${
            isSidebar ? "min-h-0 flex-1" : "max-h-[420px]"
          }`}
        >
          {filteredDocs.map((doc) => {
            const isSelected = doc.id === selectedId;
            return (
              <li
                key={doc.id}
                className={`group flex items-start justify-between gap-2 rounded-xl border p-2.5 transition ${
                  isSelected
                    ? "border-emerald-500/40 bg-emerald-500/[0.08]"
                    : "border-white/[0.06] bg-[#131318]/80 hover:border-white/[0.14] hover:bg-[#191920]"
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
                      className={`truncate text-xs font-semibold tracking-tight ${
                        isSelected ? "text-white" : "text-zinc-200"
                      }`}
                      title={doc.filename}
                    >
                      {doc.filename}
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] tabular-nums text-zinc-400">
                      -{doc.estimated_tokens_saved.toLocaleString()} tokens (
                      {doc.savings_percentage}%)
                    </p>
                    <div className="mt-1.5 flex items-center gap-1.5">
                      <span
                        className={`inline-block rounded-full px-2 py-0.5 font-mono text-[10px] font-medium ${
                          doc.is_indexed
                            ? "border border-emerald-500/25 bg-emerald-500/10 text-emerald-300"
                            : "border border-white/10 bg-white/[0.04] text-zinc-400"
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
                  className="rounded-lg p-1.5 text-zinc-500 transition hover:bg-rose-500/15 hover:text-rose-400"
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
