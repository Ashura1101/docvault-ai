"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import {
  Bot,
  Database,
  EyeOff,
  FileText,
  Loader2,
  Send,
  ShieldAlert,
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

const INLINE_TOKEN_RE = /(\*\*[^*]+\*\*|`[^`]+`|\[Documento:[^\]]+\])/g;

function renderInlineTokens(text: string): ReactNode[] {
  return text.split(INLINE_TOKEN_RE).map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={idx}
          className="rounded bg-slate-200/70 px-1 py-0.5 font-mono text-[11px] text-slate-900"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith("[Documento:") && part.endsWith("]")) {
      return (
        <span
          key={idx}
          className="mx-0.5 inline-flex items-center rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-medium text-blue-700 ring-1 ring-blue-200"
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
    <div className="space-y-2">
      {blocks.map((block, blockIdx) => {
        const lines = block
          .split("\n")
          .map((line) => line.trimEnd())
          .filter((line) => line.trim().length > 0);
        if (lines.length === 0) return null;

        const isBulletList = lines.every((line) => /^[-*]\s+/.test(line.trim()));
        if (isBulletList) {
          return (
            <ul key={blockIdx} className="list-disc space-y-1 pl-4">
              {lines.map((line, lineIdx) => (
                <li key={lineIdx}>{renderInlineTokens(line.trim().replace(/^[-*]\s+/, ""))}</li>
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

  const unindexedDocs = documents.filter((d) => !d.is_indexed);
  const indexedCount = documents.filter((d) => d.is_indexed).length;
  const selectedDoc = documents.find((d) => d.id === selectedDocId) ?? null;
  const sessionTokensUsed = turns.reduce((acc, item) => acc + (item.tokens_used ?? 0), 0);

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
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div>
              <label
                htmlFor="doc-scope"
                className="mb-1 block text-[11px] font-medium text-slate-500"
              >
                Alcance de búsqueda privada
              </label>
              <select
                id="doc-scope"
                value={selectedDocId}
                onChange={(e) => setSelectedDocId(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 outline-none focus:border-slate-900"
              >
                <option value="all">
                  Todos mis documentos indexados ({indexedCount})
                </option>
                {documents.map((doc) => (
                  <option key={doc.id} value={doc.id}>
                    {doc.filename} ({doc.is_indexed ? `${doc.chunks_count} frag.` : "Sin indexar"})
                  </option>
                ))}
              </select>
            </div>

            <label className="mt-4 flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={redactPii}
                onChange={(e) => setRedactPii(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
              />
              <EyeOff className="h-3.5 w-3.5 text-slate-500" />
              <span>Enmascarar PII antes de enviar a IA</span>
            </label>
          </div>

          <div className="flex items-center gap-2">
            <div className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-700">
              Tokens sesión: <span className="font-semibold text-slate-900">{sessionTokensUsed.toLocaleString()}</span>
            </div>

            {turns.length > 0 && (
              <button
                type="button"
                onClick={handleClearSession}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-rose-50 hover:text-rose-700"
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
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
            <div className="flex items-center gap-2">
              <Database className="h-4 w-4 shrink-0 text-amber-600" />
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
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-900 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-amber-800 disabled:opacity-60"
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
      <div className="flex min-h-[400px] flex-col justify-between rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="max-h-[480px] space-y-4 overflow-y-auto p-5">
          {turns.length === 0 ? (
            <div className="py-12 text-center">
              <Bot className="mx-auto h-9 w-9 text-slate-300" />
              <h3 className="mt-3 text-sm font-semibold text-slate-900">
                Asistente RAG Privado
              </h3>
              <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
                Recupera únicamente los 4 fragmentos más relevantes de tus propios documentos
                aislados por usuario y responde citando documento y número de fragmento.
              </p>
            </div>
          ) : (
            turns.map((turn) => (
              <div
                key={turn.id}
                className={`flex gap-3 ${
                  turn.role === "user" ? "justify-end" : "justify-start"
                }`}
              >
                {turn.role === "assistant" && (
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-white">
                    <Bot className="h-4 w-4" />
                  </div>
                )}

                <div
                  className={`max-w-[85%] space-y-2.5 rounded-2xl px-4 py-3 text-xs leading-relaxed ${
                    turn.role === "user"
                      ? "bg-slate-900 text-white"
                      : "border border-slate-200 bg-slate-50 text-slate-800"
                  }`}
                >
                  {turn.role === "assistant" ? (
                    renderFormattedAnswer(turn.content)
                  ) : (
                    <p className="whitespace-pre-wrap">{turn.content}</p>
                  )}

                  {turn.role === "assistant" && (
                    <div className="space-y-2 border-t border-slate-200 pt-2">
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                        <span className="rounded bg-white px-2 py-0.5 font-medium text-slate-700 ring-1 ring-slate-200">
                          {turn.tokens_used?.toLocaleString() ?? 0} tokens (prompt{" "}
                          {turn.prompt_tokens ?? 0} + resp {turn.completion_tokens ?? 0})
                        </span>
                        <span className="rounded bg-white px-2 py-0.5 text-slate-600 ring-1 ring-slate-200">
                          {turn.provider} · {turn.model}
                        </span>
                        {turn.pii_redacted && (
                          <span className="rounded bg-emerald-50 px-2 py-0.5 font-medium text-emerald-700 ring-1 ring-emerald-200">
                            PII protegido ({turn.pii_redactions_count ?? 0} máscaras)
                          </span>
                        )}
                      </div>

                      {turn.sources && turn.sources.length > 0 && (
                        <div className="space-y-1.5">
                          <p className="text-[11px] font-semibold text-slate-600">
                            Fuentes citadas (Top {turn.sources.length}):
                          </p>
                          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                            {turn.sources.map((src, idx) => (
                              <div
                                key={`${src.document_id}-${src.chunk_index}-${idx}`}
                                className="rounded-lg border border-slate-200 bg-white p-2"
                              >
                                <div className="flex items-center justify-between gap-1 text-[11px] font-medium text-slate-800">
                                  <span className="flex items-center gap-1 truncate">
                                    <FileText className="h-3 w-3 shrink-0 text-blue-600" />
                                    {src.filename}
                                  </span>
                                  <span className="shrink-0 text-slate-500">
                                    #{src.chunk_index} · {Math.round(src.similarity_score * 100)}%
                                  </span>
                                </div>
                                <p className="mt-1 line-clamp-2 text-[11px] text-slate-500">
                                  {src.excerpt}
                                </p>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {turn.role === "user" && (
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-200 text-slate-700">
                    <UserIcon className="h-4 w-4" />
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        {error && (
          <div
            role="alert"
            className="mx-5 mb-3 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
          >
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          className="flex items-center gap-2 border-t border-slate-200 p-3"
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
            className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-900 outline-none transition focus:border-slate-900 focus:bg-white disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={isSending || !question.trim() || documents.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-medium text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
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
