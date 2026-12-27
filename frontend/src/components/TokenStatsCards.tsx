"use client";

import { FileCheck2, Gauge, Hash, Sparkles } from "lucide-react";

import type { DocumentDetail } from "@/lib/types";

interface TokenStatsCardsProps {
  document: DocumentDetail;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function TokenStatsCards({ document }: TokenStatsCardsProps) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
        <div className="flex items-center justify-between text-xs font-medium text-emerald-800">
          <span>Tokens estimados ahorrados</span>
          <Sparkles className="h-4 w-4 text-emerald-600" />
        </div>
        <p className="mt-2 text-2xl font-bold tracking-tight text-emerald-950">
          {document.estimated_tokens_saved.toLocaleString()}
        </p>
        <p className="mt-0.5 text-xs text-emerald-700">
          {document.savings_percentage}% menos contexto que el formato bruto
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex items-center justify-between text-xs font-medium text-slate-600">
          <span>Tokens (tiktoken)</span>
          <Gauge className="h-4 w-4 text-slate-400" />
        </div>
        <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
          {document.clean_token_count.toLocaleString()}
        </p>
        <p className="mt-0.5 text-xs text-slate-500">
          Bruto: {document.raw_token_count.toLocaleString()} tokens
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex items-center justify-between text-xs font-medium text-slate-600">
          <span>Caracteres</span>
          <Hash className="h-4 w-4 text-slate-400" />
        </div>
        <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
          {document.clean_char_count.toLocaleString()}
        </p>
        <p className="mt-0.5 text-xs text-slate-500">
          Original bruto: {document.raw_char_count.toLocaleString()} chars
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex items-center justify-between text-xs font-medium text-slate-600">
          <span>Archivo verificado</span>
          <FileCheck2 className="h-4 w-4 text-slate-400" />
        </div>
        <p className="mt-2 truncate text-base font-semibold text-slate-900" title={document.filename}>
          {document.filename}
        </p>
        <p className="mt-1 text-xs text-slate-500">
          <span className="uppercase">{document.file_type}</span> · {formatBytes(document.file_size_bytes)} · Magic Bytes OK
        </p>
      </div>
    </div>
  );
}
