"use client";

import { FileCheck2, Gauge, Hash, ShieldCheck, Sparkles } from "lucide-react";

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
  const clampedSavings = Math.min(100, Math.max(0, document.savings_percentage));

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {/* Savings Hero Metric */}
      <div className="rounded-2xl border border-emerald-200/90 bg-gradient-to-b from-emerald-50/70 to-white p-4 shadow-editorial">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium uppercase tracking-wider text-emerald-800">
            Tokens ahorrados
          </span>
          <Sparkles className="h-4 w-4 text-emerald-600" />
        </div>

        <div className="mt-2.5 flex items-baseline gap-2">
          <p className="font-mono text-2xl font-bold tracking-tight tabular-nums text-emerald-950">
            {document.estimated_tokens_saved.toLocaleString()}
          </p>
          <span className="rounded-full bg-emerald-100 px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-emerald-800">
            -{document.savings_percentage}%
          </span>
        </div>

        <div className="mt-3 space-y-1">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-emerald-100">
            <div
              className="h-full rounded-full bg-emerald-600 transition-all duration-300"
              style={{ width: `${clampedSavings}%` }}
            />
          </div>
          <p className="text-[11px] text-emerald-800/80">
            Reducción frente al formato bruto
          </p>
        </div>
      </div>

      {/* Clean vs Raw Tokens */}
      <div className="rounded-2xl border border-zinc-200/90 bg-white p-4 shadow-editorial">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
            Tokens (tiktoken)
          </span>
          <Gauge className="h-4 w-4 text-zinc-400" />
        </div>
        <p className="mt-2.5 font-mono text-2xl font-bold tracking-tight tabular-nums text-zinc-950">
          {document.clean_token_count.toLocaleString()}
        </p>
        <p className="mt-2 font-mono text-[11px] tabular-nums text-zinc-500">
          Bruto: {document.raw_token_count.toLocaleString()} tokens
        </p>
      </div>

      {/* Clean vs Raw Chars */}
      <div className="rounded-2xl border border-zinc-200/90 bg-white p-4 shadow-editorial">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
            Caracteres
          </span>
          <Hash className="h-4 w-4 text-zinc-400" />
        </div>
        <p className="mt-2.5 font-mono text-2xl font-bold tracking-tight tabular-nums text-zinc-950">
          {document.clean_char_count.toLocaleString()}
        </p>
        <p className="mt-2 font-mono text-[11px] tabular-nums text-zinc-500">
          Bruto: {document.raw_char_count.toLocaleString()} chars
        </p>
      </div>

      {/* Verified File Metadata */}
      <div className="rounded-2xl border border-zinc-200/90 bg-white p-4 shadow-editorial">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
            Archivo verificado
          </span>
          <FileCheck2 className="h-4 w-4 text-zinc-400" />
        </div>
        <p
          className="mt-2.5 truncate text-sm font-semibold tracking-tight text-zinc-950"
          title={document.filename}
        >
          {document.filename}
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
          <span className="rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 font-semibold uppercase text-zinc-700">
            {document.file_type}
          </span>
          <span className="tabular-nums text-zinc-500">
            {formatBytes(document.file_size_bytes)}
          </span>
          <span className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 font-medium text-emerald-700">
            <ShieldCheck className="h-3 w-3" />
            Magic Bytes OK
          </span>
        </div>
      </div>
    </div>
  );
}
