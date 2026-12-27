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
    <div className="overflow-hidden rounded-2xl border border-zinc-200/90 bg-white shadow-editorial">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200/90 bg-zinc-50/90 px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-600">
            <FileText className="h-3.5 w-3.5" />
          </div>
          <div className="min-w-0">
            <p className="truncate font-mono text-xs font-semibold text-zinc-900">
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
                ? "border-zinc-300 bg-white text-zinc-900 shadow-sm"
                : "border-zinc-200 bg-transparent text-zinc-500 hover:bg-white hover:text-zinc-800"
            }`}
          >
            <WrapText className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Ajuste</span>
          </button>

          {onOpenChat && (
            <button
              type="button"
              onClick={onOpenChat}
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50/80 px-2.5 py-1.5 text-xs font-medium text-blue-700 transition hover:bg-blue-100/80"
            >
              <MessageSquareText className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Preguntar en RAG</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 shadow-sm transition hover:border-zinc-300 hover:bg-zinc-50 hover:text-zinc-950"
          >
            <Download className="h-3.5 w-3.5" />
            Descargar .md
          </button>

          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#09090B] px-3 py-1.5 text-xs font-medium text-white shadow-sm transition hover:bg-zinc-800"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" />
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
        className={`editorial-scroll max-h-[560px] overflow-auto bg-[#FCFCFB] p-5 font-mono text-[12.5px] leading-6 text-zinc-800 ${
          wrapLines ? "whitespace-pre-wrap break-words" : "whitespace-pre"
        }`}
      >
        {markdown}
      </pre>
    </div>
  );
}
