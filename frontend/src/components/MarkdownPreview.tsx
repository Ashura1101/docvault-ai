"use client";

import { useState } from "react";
import {
  Check,
  Copy,
  Download,
  FileText,
  MessageSquareText,
  WrapText,
} from "lucide-react";

interface MarkdownPreviewProps {
  filename: string;
  markdown: string;
  onOpenChat?: () => void;
}

export function MarkdownPreview({
  filename,
  markdown,
  onOpenChat,
}: MarkdownPreviewProps) {
  const [copied, setCopied] = useState(false);
  const [wrapLines, setWrapLines] = useState(true);

  const baseName = filename.replace(/\.[^.]+$/, "");
  const lineCount = markdown ? markdown.split("\n").length : 0;

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(markdown);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignored if clipboard permission is blocked.
    }
  }

  function handleDownload() {
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${baseName}.md`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#131318] shadow-obsidian">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] bg-[#0F0F14] px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-emerald-500/25 bg-emerald-500/10 text-emerald-400">
            <FileText className="h-3.5 w-3.5" />
          </div>
          <div className="min-w-0">
            <p className="truncate font-mono text-xs font-semibold text-zinc-100">
              {baseName}.md
            </p>
            <p className="font-mono text-[10px] tabular-nums text-zinc-500">
              {lineCount.toLocaleString()} líneas ·{" "}
              {markdown.length.toLocaleString()} chars · Markdown listo para LLM
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setWrapLines((prev) => !prev)}
            title="Alternar ajuste de línea"
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
              wrapLines
                ? "border-white/20 bg-white/10 text-white"
                : "border-white/10 bg-transparent text-zinc-400 hover:bg-white/5 hover:text-zinc-200"
            }`}
          >
            <WrapText className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Ajuste</span>
          </button>

          {onOpenChat && (
            <button
              type="button"
              onClick={onOpenChat}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/30 bg-sky-500/10 px-2.5 py-1.5 text-xs font-medium text-sky-300 transition hover:bg-sky-500/20"
            >
              <MessageSquareText className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Preguntar en RAG</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#191920] px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-white/20 hover:bg-white/10 hover:text-white"
          >
            <Download className="h-3.5 w-3.5" />
            Descargar .md
          </button>

          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 transition hover:bg-emerald-400"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5" />
                ¡Copiado!
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copiar
              </>
            )}
          </button>
        </div>
      </div>

      <pre
        className={`editorial-scroll max-h-[560px] overflow-auto bg-[#0B0B0E] p-5 font-mono text-[12.5px] leading-6 text-zinc-200 ${
          wrapLines ? "whitespace-pre-wrap break-words" : "whitespace-pre"
        }`}
      >
        {markdown}
      </pre>
    </div>
  );
}
