"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  Bot,
  Database,
  EyeOff,
  FileText,
  Loader2,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  User as UserIcon,
} from "lucide-react";

import {
  ApiError,
  askDocuments,
  clearChatHistory,
  getChatHistory,
  indexDocument,
} from "@/lib/api";
import type { ChatSource, DocumentSummary } from "@/lib/types";

interface RagChatPanelProps {
  documents: DocumentSummary[];
  onDocumentIndexed: () => Promise<void>;
  onAuthError: () => void;
}

interface ChatTurn {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources?: ChatSource[];
  tokens_used?: number;
  prompt_tokens?: number;
  completion_tokens?: number;
  provider?: string;
  model?: string;
  pii_redacted?: boolean;
  pii_redactions_count?: number;
}

const SUGGESTED_QUESTIONS = [
  "Resume los puntos clave y conclusiones principales",
  "¿Qué cifras, fechas o plazos relevantes aparecen?",
  "¿Existen riesgos, cláusulas o requisitos críticos?",
];

const INLINE_TOKEN_RE = /(\*\*[^*]+\*\*|`[^`]+`|\[Documento:[^\]]+\])/g;

function renderInlineTokens(text: string): ReactNode[] {
  return text.split(INLINE_TOKEN_RE).map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={idx}
          className="rounded border border-white/10 bg-[#1B1B24] px-1.5 py-0.5 font-mono text-[11px] text-emerald-300"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith("[Documento:") && part.endsWith("]")) {
      return (
        <span
          key={idx}
          className="mx-0.5 inline-flex items-center rounded-md border border-sky-500/30 bg-sky-500/10 px-1.5 py-0.5 font-mono text-[10px] font-medium text-sky-300"
        >
          {part.slice(1, -1)}
        </span>
      );
    }
    return part;
  });
}

function renderFormattedAnswer(text: string): ReactNode {
  const blocks = text.split(/\n{2,}/);
  return (
    <div className="space-y-2.5">
      {blocks.map((block, blockIdx) => {
        const lines = block
          .split("\n")
          .map((line) => line.trimEnd())
          .filter((line) => line.trim().length > 0);
        if (lines.length === 0) return null;

        const isBulletList = lines.every((line) => /^[-*]\s+/.test(line.trim()));
        if (isBulletList) {
          return (
            <ul key={blockIdx} className="list-disc space-y-1.5 pl-4">
              {lines.map((line, lineIdx) => (
                <li key={lineIdx}>
                  {renderInlineTokens(line.trim().replace(/^[-*]\s+/, ""))}
                </li>
              ))}
            </ul>
          );
        }

        return (
          <p key={blockIdx} className="whitespace-pre-wrap">
            {lines.map((line, lineIdx) => (
              <span key={lineIdx}>
                {lineIdx > 0 && <br />}
                {renderInlineTokens(line)}
              </span>
            ))}
          </p>
        );
      })}
    </div>
  );
}

export function RagChatPanel({
  documents,
  onDocumentIndexed,
  onAuthError,
}: RagChatPanelProps) {
  const [selectedDocId, setSelectedDocId] = useState<string>("all");
  const [redactPii, setRedactPii] = useState<boolean>(true);
  const [question, setQuestion] = useState<string>("");
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [isSending, setIsSending] = useState<boolean>(false);
  const [isIndexing, setIsIndexing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const feedEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (selectedDocId !== "all" && !documents.some((d) => d.id === selectedDocId)) {
      setSelectedDocId("all");
    }
  }, [documents, selectedDocId]);

  useEffect(() => {
    let active = true;

    async function loadHistory() {
      try {
        const res = await getChatHistory(selectedDocId === "all" ? null : selectedDocId);
        if (!active) return;
        const hydrated: ChatTurn[] = res.items
          .filter((item) => item.role === "user" || item.role === "assistant")
          .map((item) => ({
            id: item.id,
            role: item.role as "user" | "assistant",
            content: item.content,
            tokens_used: item.tokens_used,
          }));
        setTurns(hydrated);
      } catch (err) {
        if (!active) return;
        if (err instanceof ApiError && err.status === 401) {
          onAuthError();
        }
      }
    }

    loadHistory();
    return () => {
      active = false;
    };
  }, [selectedDocId, onAuthError]);

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [turns, isSending]);

  const unindexedDocs = documents.filter((d) => !d.is_indexed);
  const indexedCount = documents.filter((d) => d.is_indexed).length;
  const selectedDoc = documents.find((d) => d.id === selectedDocId) ?? null;
  const sessionTokensUsed = turns.reduce(
    (acc, item) => acc + (item.tokens_used ?? 0),
    0
  );

  async function handleIndexTarget(docId?: string) {
    setError(null);
    setIsIndexing(true);
    try {
      const targets = docId ? [docId] : unindexedDocs.map((d) => d.id);
      for (const id of targets) {
        await indexDocument(id);
      }
      await onDocumentIndexed();
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) {
          onAuthError();
          return;
        }
        setError(err.message);
      } else {
        setError("Error al indexar el documento para búsqueda vectorial.");
      }
    } finally {
      setIsIndexing(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = question.trim();
    if (!trimmed || isSending) return;

    setError(null);
    setIsSending(true);
    const userTurn: ChatTurn = {
      id: `u-${Date.now()}`,
      role: "user",
      content: trimmed,
    };
    setTurns((prev) => [...prev, userTurn]);
    setQuestion("");

    try {
      const response = await askDocuments({
        question: trimmed,
        document_id: selectedDocId === "all" ? null : selectedDocId,
        redact_pii: redactPii,
      });

      const assistantTurn: ChatTurn = {
        id: `a-${Date.now()}`,
        role: "assistant",
        content: response.answer,
        sources: response.sources,
        tokens_used: response.tokens_used,
        prompt_tokens: response.prompt_tokens,
        completion_tokens: response.completion_tokens,
        provider: response.provider,
        model: response.model,
        pii_redacted: response.pii_redacted,
        pii_redactions_count: response.pii_redactions_count,
      };
      setTurns((prev) => [...prev, assistantTurn]);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) {
          onAuthError();
          return;
        }
        setError(err.message);
      } else {
        setError("No se pudo obtener respuesta del asistente RAG.");
      }
    } finally {
      setIsSending(false);
    }
  }

  async function handleClearSession() {
    setError(null);
    try {
      await clearChatHistory();
      setTurns([]);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onAuthError();
      }
    }
  }

  return (
    <div className="space-y-4">
      {/* Controls & Privacy Bar */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#131318] p-4 shadow-obsidian">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label
                htmlFor="doc-scope"
                className="mb-1.5 block text-[11px] font-medium uppercase tracking-wider text-zinc-400"
              >
                Alcance vectorial
              </label>
              <select
                id="doc-scope"
                value={selectedDocId}
                onChange={(e) => setSelectedDocId(e.target.value)}
                className="rounded-xl border border-white/10 bg-[#0B0B0E] px-3 py-2 text-xs font-medium text-zinc-100 outline-none transition focus:border-emerald-500/60"
              >
                <option value="all">
                  Todos mis documentos indexados ({indexedCount})
                </option>
                {documents.map((doc) => (
                  <option key={doc.id} value={doc.id}>
                    {doc.filename} (
                    {doc.is_indexed ? `${doc.chunks_count} frag.` : "Sin indexar"})
                  </option>
                ))}
              </select>
            </div>

            {/* Tactile PII Redaction Switch */}
            <button
              type="button"
              role="switch"
              aria-checked={redactPii}
              onClick={() => setRedactPii((prev) => !prev)}
              className={`inline-flex items-center gap-2.5 rounded-xl border px-3 py-2 text-xs font-medium transition ${
                redactPii
                  ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-300"
                  : "border-white/10 bg-[#0B0B0E] text-zinc-400 hover:border-white/20 hover:text-zinc-200"
              }`}
            >
              <EyeOff
                className={`h-3.5 w-3.5 ${
                  redactPii ? "text-emerald-400" : "text-zinc-500"
                }`}
              />
              <span>Enmascarar PII</span>
              <span
                aria-hidden="true"
                className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${
                  redactPii ? "bg-emerald-500" : "bg-zinc-700"
                }`}
              >
                <span
                  className={`inline-block h-3 w-3 transform rounded-full bg-white shadow transition-transform ${
                    redactPii ? "translate-x-3.5" : "translate-x-0.5"
                  }`}
                />
              </span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <div className="rounded-xl border border-white/10 bg-[#0B0B0E] px-3 py-2 font-mono text-xs text-zinc-300">
              Tokens sesión:{" "}
              <span className="font-semibold tabular-nums text-white">
                {sessionTokensUsed.toLocaleString()}
              </span>
            </div>

            {turns.length > 0 && (
              <button
                type="button"
                onClick={handleClearSession}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#191920] px-3 py-2 text-xs font-medium text-zinc-300 transition hover:border-rose-500/30 hover:bg-rose-500/10 hover:text-rose-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Limpiar
              </button>
            )}
          </div>
        </div>

        {/* Indexing callout if selected doc or any doc isn't indexed yet */}
        {((selectedDoc && !selectedDoc.is_indexed) ||
          (selectedDocId === "all" && unindexedDocs.length > 0)) && (
          <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
            <div className="flex items-center gap-2">
              <Database className="h-4 w-4 shrink-0 text-amber-400" />
              <span>
                {selectedDoc
                  ? `"${selectedDoc.filename}" aún no tiene vectores en pgvector.`
                  : `${unindexedDocs.length} documento(s) aún no están indexados para búsqueda RAG.`}
              </span>
            </div>
            <button
              type="button"
              disabled={isIndexing}
              onClick={() => handleIndexTarget(selectedDoc?.id)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-semibold text-zinc-950 transition hover:bg-amber-300 disabled:opacity-60"
            >
              {isIndexing ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Indexando...
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5" />
                  Indexar para RAG
                </>
              )}
            </button>
          </div>
        )}
      </div>

      {/* Chat Messages Area */}
      <div className="flex min-h-[460px] flex-col justify-between overflow-hidden rounded-2xl border border-white/[0.08] bg-[#131318] shadow-obsidian">
        <div className="editorial-scroll max-h-[500px] flex-1 space-y-5 overflow-y-auto p-5">
          {turns.length === 0 ? (
            <div className="bg-vault-dots rounded-2xl border border-dashed border-white/10 bg-[#0B0B0E]/60 px-5 py-12 text-center">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/15 text-emerald-400">
                <Bot className="h-5 w-5" />
              </div>
              <h3 className="mt-3.5 text-sm font-semibold tracking-tight text-zinc-100">
                Asistente RAG Privado
              </h3>
              <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-zinc-400">
                Recupera únicamente los 4 fragmentos más relevantes de tus propios
                documentos aislados por usuario y responde citando documento y número
                de fragmento.
              </p>

              <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                {SUGGESTED_QUESTIONS.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    disabled={documents.length === 0 || isSending}
                    onClick={() => setQuestion(suggestion)}
                    className="rounded-full border border-white/10 bg-[#0B0B0E] px-3 py-1.5 text-[11px] font-medium text-zinc-300 transition hover:border-emerald-500/40 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            turns.map((turn) => {
              const hasTokenBreakdown =
                turn.prompt_tokens !== undefined &&
                turn.completion_tokens !== undefined;
              const hasProviderInfo = Boolean(turn.provider || turn.model);

              return (
                <div
                  key={turn.id}
                  className={`animate-fade-in flex gap-3 ${
                    turn.role === "user" ? "justify-end" : "justify-start"
                  }`}
                >
                  {turn.role === "assistant" && (
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/15 text-emerald-400">
                      <Bot className="h-4 w-4" />
                    </div>
                  )}

                  <div
                    className={`max-w-[85%] space-y-3 rounded-2xl px-4 py-3 text-xs leading-relaxed ${
                      turn.role === "user"
                        ? "rounded-tr-sm border border-white/10 bg-zinc-800/95 text-zinc-100"
                        : "rounded-tl-sm border border-white/[0.08] bg-[#0F0F14] text-zinc-200"
                    }`}
                  >
                    {turn.role === "assistant" ? (
                      renderFormattedAnswer(turn.content)
                    ) : (
                      <p className="whitespace-pre-wrap">{turn.content}</p>
                    )}

                    {turn.role === "assistant" && (
                      <div className="space-y-2.5 border-t border-white/[0.08] pt-2.5">
                        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10.5px] text-zinc-400">
                          {typeof turn.tokens_used === "number" && (
                            <span className="rounded-md border border-white/[0.08] bg-[#16161D] px-2 py-0.5 font-medium tabular-nums text-zinc-200">
                              {turn.tokens_used.toLocaleString()} tokens
                              {hasTokenBreakdown
                                ? ` (prompt ${turn.prompt_tokens} + resp ${turn.completion_tokens})`
                                : ""}
                            </span>
                          )}
                          {hasProviderInfo && (
                            <span className="rounded-md border border-white/[0.08] bg-[#16161D] px-2 py-0.5 text-zinc-300">
                              {[turn.provider, turn.model].filter(Boolean).join(" · ")}
                            </span>
                          )}
                          {turn.pii_redacted && (
                            <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 font-medium text-emerald-300">
                              <ShieldCheck className="h-3 w-3" />
                              PII protegido ({turn.pii_redactions_count ?? 0} máscaras)
                            </span>
                          )}
                        </div>

                        {turn.sources && turn.sources.length > 0 && (
                          <div className="space-y-2">
                            <p className="text-[11px] font-semibold tracking-tight text-zinc-300">
                              Fuentes citadas (Top {turn.sources.length})
                            </p>
                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                              {turn.sources.map((src, idx) => {
                                const similarityPct = Math.min(
                                  100,
                                  Math.max(0, Math.round(src.similarity_score * 100))
                                );
                                return (
                                  <div
                                    key={`${src.document_id}-${src.chunk_index}-${idx}`}
                                    className="rounded-xl border border-white/[0.08] bg-[#15151C] p-2.5"
                                  >
                                    <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-zinc-100">
                                      <span className="flex min-w-0 items-center gap-1.5 truncate">
                                        <FileText className="h-3.5 w-3.5 shrink-0 text-sky-400" />
                                        <span className="truncate">{src.filename}</span>
                                      </span>
                                      <span className="shrink-0 rounded border border-sky-500/30 bg-sky-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-sky-300">
                                        #{src.chunk_index} · {similarityPct}%
                                      </span>
                                    </div>
                                    <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-zinc-800">
                                      <div
                                        className="h-full rounded-full bg-sky-400"
                                        style={{ width: `${similarityPct}%` }}
                                      />
                                    </div>
                                    <p className="mt-1.5 line-clamp-2 text-[11px] leading-snug text-zinc-400">
                                      {src.excerpt}
                                    </p>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {turn.role === "user" && (
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#191920] text-zinc-300">
                      <UserIcon className="h-4 w-4" />
                    </div>
                  )}
                </div>
              );
            })
          )}

          {isSending && (
            <div className="animate-fade-in flex justify-start gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/15 text-emerald-400">
                <Bot className="h-4 w-4" />
              </div>
              <div className="inline-flex items-center gap-2 rounded-2xl rounded-tl-sm border border-white/[0.08] bg-[#0F0F14] px-4 py-3 text-xs text-zinc-300">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-400" />
                Buscando fragmentos en pgvector y redactando respuesta...
              </div>
            </div>
          )}

          <div ref={feedEndRef} />
        </div>

        {error && (
          <div
            role="alert"
            className="mx-5 mb-3 flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200"
          >
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          className="flex items-center gap-2 border-t border-white/[0.08] bg-[#0E0E12] p-3"
        >
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={
              documents.length === 0
                ? "Sube un documento primero en la pestaña Extractor..."
                : "Haz una pregunta sobre tus documentos privados..."
            }
            disabled={isSending || documents.length === 0}
            className="flex-1 rounded-xl border border-white/10 bg-[#09090B] px-3.5 py-2.5 text-xs text-zinc-100 outline-none transition placeholder:text-zinc-500 focus:border-emerald-500/60 disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={isSending || !question.trim() || documents.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-semibold text-zinc-950 shadow-glow-emerald transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Send className="h-3.5 w-3.5" />
            )}
            Preguntar
          </button>
        </form>
      </div>
    </div>
  );
}
