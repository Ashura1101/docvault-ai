"use client";

import { useState } from "react";
import { Check, Copy, Download, FileText } from "lucide-react";

interface MarkdownPreviewProps {
  filename: string;
  markdown: string;
}

export function MarkdownPreview({ filename, markdown }: MarkdownPreviewProps) {
  const [copied, setCopied] = useState(false);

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
    const baseName = filename.replace(/\.[^.]+$/, "");
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${baseName}.md`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3">
        <div className="flex items-center gap-2 text-xs font-medium text-slate-700">
          <FileText className="h-4 w-4 text-slate-500" />
          <span>Markdown limpio listo para LLM</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
          >
            <Download className="h-3.5 w-3.5" />
            Descargar .md
          </button>

          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-slate-800"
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

      <pre className="max-h-[540px] overflow-auto p-5 font-mono text-xs leading-relaxed text-slate-800 whitespace-pre-wrap break-words">
        {markdown}
      </pre>
    </div>
  );
}
