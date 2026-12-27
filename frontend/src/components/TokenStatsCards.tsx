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
    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
      {/* Savings Hero Metric */}
      <div className="rounded-2xl border border-emerald-500/30 bg-gradient-to-b from-emerald-500/[0.12] to-[#131318] p-4 shadow-obsidian">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium uppercase tracking-wider text-emerald-300">
            Tokens ahorrados
          </span>
          <Sparkles className="h-4 w-4 text-emerald-400" />
        </div>

        <div className="mt-2.5 flex items-baseline gap-2">
          <p className="font-mono text-2xl font-bold tracking-tight tabular-nums text-emerald-50">
            {document.estimated_tokens_saved.toLocaleString()}
          </p>
          <span className="rounded-full border border-emerald-500/30 bg-emerald-500/20 px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-emerald-300">
            -{document.savings_percentage}%
          </span>
        </div>

        <div className="mt-3 space-y-1.5">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-emerald-950/80">
            <div
              className="h-full rounded-full bg-emerald-400 transition-all duration-300"
              style={{ width: `${clampedSavings}%` }}
            />
          </div>
          <p className="text-[11px] text-emerald-200/70">
            Reducción frente al formato bruto
          </p>
        </div>
      </div>

      {/* Clean vs Raw Tokens */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#131318] p-4 shadow-obsidian">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
            Tokens (tiktoken)
          </span>
          <Gauge className="h-4 w-4 text-zinc-500" />
        </div>
        <p className="mt-2.5 font-mono text-2xl font-bold tracking-tight tabular-nums text-zinc-100">
          {document.clean_token_count.toLocaleString()}
        </p>
        <p className="mt-2 font-mono text-[11px] tabular-nums text-zinc-500">
          Bruto: {document.raw_token_count.toLocaleString()} tokens
        </p>
      </div>

      {/* Clean vs Raw Chars */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#131318] p-4 shadow-obsidian">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
            Caracteres
          </span>
          <Hash className="h-4 w-4 text-zinc-500" />
        </div>
        <p className="mt-2.5 font-mono text-2xl font-bold tracking-tight tabular-nums text-zinc-100">
          {document.clean_char_count.toLocaleString()}
        </p>
        <p className="mt-2 font-mono text-[11px] tabular-nums text-zinc-500">
          Bruto: {document.raw_char_count.toLocaleString()} chars
        </p>
      </div>

      {/* Verified File Metadata */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#131318] p-4 shadow-obsidian">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
            Archivo verificado
          </span>
          <FileCheck2 className="h-4 w-4 text-zinc-500" />
        </div>
        <p
          className="mt-2.5 truncate text-sm font-semibold tracking-tight text-zinc-100"
          title={document.filename}
        >
          {document.filename}
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
          <span className="rounded border border-white/10 bg-[#0B0B0E] px-1.5 py-0.5 font-semibold uppercase text-zinc-200">
            {document.file_type}
          </span>
          <span className="tabular-nums text-zinc-400">
            {formatBytes(document.file_size_bytes)}
          </span>
          <span className="inline-flex items-center gap-1 rounded border border-emerald-500/25 bg-emerald-500/10 px-1.5 py-0.5 font-medium text-emerald-300">
            <ShieldCheck className="h-3 w-3" />
            Magic Bytes OK
          </span>
        </div>
      </div>
    </div>
  );
}
