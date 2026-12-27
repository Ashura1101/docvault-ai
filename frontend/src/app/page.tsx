"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Database,
  FileCode2,
  Loader2,
  LogOut,
  MessageSquareText,
  Shield,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

import { DocumentHistory } from "@/components/DocumentHistory";
import { FileDropzone } from "@/components/FileDropzone";
import { MarkdownPreview } from "@/components/MarkdownPreview";
import { Navbar } from "@/components/Navbar";
import { RagChatPanel } from "@/components/RagChatPanel";
import { TokenStatsCards } from "@/components/TokenStatsCards";
import {
  ApiError,
  clearStoredToken,
  deleteDocument,
  extractDocument,
  getDocument,
  getMe,
  getStoredToken,
  listDocuments,
  refreshSession,
} from "@/lib/api";
import type { DocumentDetail, DocumentSummary, User } from "@/lib/types";

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [documents, setDocuments] = useState<DocumentSummary[]>([]);
  const [selectedDoc, setSelectedDoc] = useState<DocumentDetail | null>(null);
  const [isInitializing, setIsInitializing] = useState(true);
  const [isExtracting, setIsExtracting] = useState(false);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"extract" | "chat">("extract");
  const lastRefreshAtRef = useRef<number>(0);

  const loadHistory = useCallback(async (preferredDocId?: string) => {
    const list = await listDocuments();
    setDocuments(list.items);

    const targetId = preferredDocId ?? list.items[0]?.id ?? null;
    if (targetId) {
      const detail = await getDocument(targetId);
      setSelectedDoc(detail);
    } else {
      setSelectedDoc(null);
    }
  }, []);

  useEffect(() => {
    let active = true;

    async function bootstrap() {
      const token = getStoredToken();
      if (!token) {
        router.replace("/login");
        return;
      }

      try {
        let profile: User;
        try {
          const refreshed = await refreshSession();
          profile = refreshed.user;
          lastRefreshAtRef.current = Date.now();
        } catch (refreshErr) {
          if (
            refreshErr instanceof ApiError &&
            (refreshErr.status === 404 || refreshErr.status === 405)
          ) {
            profile = await getMe();
          } else {
            throw refreshErr;
          }
        }
        if (!active) return;
        setUser(profile);
        await loadHistory();
      } catch (err) {
        if (!active) return;
        if (err instanceof ApiError && err.status === 401) {
          router.replace("/login");
          return;
        }
      } finally {
        if (active) setIsInitializing(false);
      }
    }

    bootstrap();
    return () => {
      active = false;
    };
  }, [loadHistory, router]);

  useEffect(() => {
    const REFRESH_INTERVAL_MS = 30 * 60 * 1000;

    async function handleVisibilityChange() {
      if (document.visibilityState !== "visible") return;
      if (!getStoredToken()) return;
      if (Date.now() - lastRefreshAtRef.current < REFRESH_INTERVAL_MS) return;

      try {
        await refreshSession();
        lastRefreshAtRef.current = Date.now();
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          router.replace("/login");
        }
      }
    }

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [router]);

  async function handleFileSelected(file: File) {
    setExtractError(null);
    setIsExtracting(true);
    try {
      const created = await extractDocument(file);
      setSelectedDoc(created);
      const list = await listDocuments();
      setDocuments(list.items);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) {
          router.replace("/login");
          return;
        }
        setExtractError(err.message);
      } else {
        setExtractError("Error inesperado al procesar el documento.");
      }
    } finally {
      setIsExtracting(false);
    }
  }

  async function handleSelectDocument(id: string) {
    try {
      const detail = await getDocument(id);
      setSelectedDoc(detail);
      setExtractError(null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.replace("/login");
      }
    }
  }

  async function handleDeleteDocument(id: string) {
    try {
      await deleteDocument(id);
      const remaining = documents.filter((item) => item.id !== id);
      setDocuments(remaining);

      if (selectedDoc?.id === id) {
        if (remaining.length > 0) {
          const next = await getDocument(remaining[0].id);
          setSelectedDoc(next);
        } else {
          setSelectedDoc(null);
        }
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.replace("/login");
      }
    }
  }

  const handleAuthError = useCallback(() => {
    router.replace("/login");
  }, [router]);

  function handleLogout() {
    clearStoredToken();
    router.replace("/login");
  }

  const indexedCount = documents.filter((d) => d.is_indexed).length;
  const totalSavedTokens = documents.reduce(
    (acc, doc) => acc + doc.estimated_tokens_saved,
    0
  );
  const userInitial = user?.email ? user.email.trim().charAt(0).toUpperCase() : "U";

  if (isInitializing) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#09090B]">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/15 text-emerald-400 shadow-obsidian">
          <ShieldCheck className="h-5 w-5" />
        </div>
        <div className="flex items-center gap-2 text-xs font-medium text-zinc-400">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-400" />
          Cargando bóveda segura...
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#09090B] text-zinc-100 lg:flex">
      {/* Desktop Dark Sidebar */}
      <aside className="hidden border-r border-white/[0.08] bg-[#0E0E12] lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-80 lg:shrink-0 lg:flex-col">
        {/* Sidebar Brand */}
        <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/15 text-emerald-400 shadow-obsidian">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-semibold tracking-tight text-zinc-100">
                DocVault AI
              </p>
              <p className="font-mono text-[10px] text-zinc-500">
                0-Tokens · RAG Privado
              </p>
            </div>
          </div>
          <span className="rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] font-medium text-emerald-300">
            RLS
          </span>
        </div>

        {/* Workspace Module Navigation */}
        <nav aria-label="Módulos principales" className="space-y-1 px-3 pt-3">
          <button
            type="button"
            onClick={() => setActiveTab("extract")}
            className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-medium transition ${
              activeTab === "extract"
                ? "border border-white/10 bg-white/[0.08] text-white shadow-obsidian"
                : "border border-transparent text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200"
            }`}
          >
            <span className="flex items-center gap-2.5">
              <FileCode2
                className={`h-4 w-4 ${
                  activeTab === "extract" ? "text-emerald-400" : "text-zinc-500"
                }`}
              />
              Extractor 0-Tokens
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("chat")}
            className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-medium transition ${
              activeTab === "chat"
                ? "border border-white/10 bg-white/[0.08] text-white shadow-obsidian"
                : "border border-transparent text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200"
            }`}
          >
            <span className="flex items-center gap-2.5">
              <MessageSquareText
                className={`h-4 w-4 ${
                  activeTab === "chat" ? "text-sky-400" : "text-zinc-500"
                }`}
              />
              Chat RAG Privado
            </span>
            {indexedCount > 0 && (
              <span className="rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-emerald-300">
                {indexedCount}
              </span>
            )}
          </button>
        </nav>

        <div className="my-3 border-t border-white/[0.06]" />

        {/* Private Vault History inside Sidebar */}
        <div className="min-h-0 flex-1 px-3 pb-3">
          <DocumentHistory
            variant="sidebar"
            documents={documents}
            selectedId={selectedDoc?.id ?? null}
            onSelect={handleSelectDocument}
            onDelete={handleDeleteDocument}
          />
        </div>

        {/* User Footer */}
        {user?.email && (
          <div className="flex items-center justify-between gap-2 border-t border-white/[0.08] bg-[#0B0B0F] p-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-emerald-500/30 bg-emerald-500/15 font-mono text-xs font-semibold text-emerald-300">
                {userInitial}
              </span>
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-zinc-200" title={user.email}>
                  {user.email}
                </p>
                <p className="font-mono text-[10px] text-zinc-500">Sesión JWT activa</p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              title="Cerrar sesión"
              aria-label="Cerrar sesión"
              className="rounded-lg border border-white/10 bg-[#131318] p-2 text-zinc-400 transition hover:border-white/20 hover:bg-[#191920] hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </aside>

      {/* Main Workspace Area */}
      <div className="relative flex min-w-0 flex-1 flex-col">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-56 bg-[radial-gradient(ellipse_at_top,rgba(16,185,129,0.08),transparent_70%)]" />

        {/* Mobile / Tablet Top Navbar */}
        <div className="lg:hidden">
          <Navbar
            userEmail={user?.email ?? null}
            onLogout={handleLogout}
            activeTab={activeTab}
            onTabChange={setActiveTab}
            indexedCount={indexedCount}
          />
        </div>

        <main className="relative z-10 mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {/* Mobile Tab Switcher */}
          <div className="mb-5 grid grid-cols-2 rounded-xl border border-white/[0.08] bg-[#131318] p-1 shadow-obsidian md:hidden">
            <button
              type="button"
              onClick={() => setActiveTab("extract")}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition ${
                activeTab === "extract"
                  ? "bg-white/10 text-white"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <FileCode2 className="h-3.5 w-3.5" />
              Extractor 0-Tokens
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("chat")}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition ${
                activeTab === "chat"
                  ? "bg-white/10 text-white"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <MessageSquareText className="h-3.5 w-3.5" />
              Chat RAG ({indexedCount})
            </button>
          </div>

          {/* Workspace Header */}
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-white/[0.08] pb-5">
            <div>
              <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                {activeTab === "extract"
                  ? "Pipeline de extracción local"
                  : "Consulta vectorial multi-tenant"}
              </p>
              <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-100">
                {activeTab === "extract"
                  ? "Extractor 0-Tokens"
                  : "Preguntar a mis documentos"}
              </h1>
              <p className="mt-1 text-xs text-zinc-400">
                {activeTab === "extract"
                  ? "Normaliza documentos corporativos a Markdown estructurado antes de enviarlos a un LLM."
                  : "Recupera Top-4 fragmentos en pgvector aislados por usuario con citas verificables."}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {activeTab === "extract" && documents.length > 0 && (
                <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3 py-1.5 text-xs">
                  <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
                  <span className="text-emerald-200">
                    Ahorro acumulado:{" "}
                    <strong className="font-mono font-semibold tabular-nums text-emerald-300">
                      {totalSavedTokens.toLocaleString()}
                    </strong>{" "}
                    tokens
                  </span>
                </div>
              )}

              {activeTab === "chat" && (
                <div className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-[#131318] px-3 py-1.5 text-xs text-zinc-300 shadow-obsidian">
                  <Database className="h-3.5 w-3.5 text-sky-400" />
                  <span className="font-mono tabular-nums text-white">
                    {indexedCount}/{documents.length}
                  </span>
                  <span>documentos indexados</span>
                </div>
              )}
            </div>
          </div>

          {/* Active Workspace Content */}
          <div className="space-y-5">
            {activeTab === "extract" ? (
              <>
                <FileDropzone
                  isExtracting={isExtracting}
                  error={extractError}
                  onFileSelected={handleFileSelected}
                />

                {selectedDoc ? (
                  <div className="animate-fade-in space-y-4">
                    <TokenStatsCards document={selectedDoc} />
                    <MarkdownPreview
                      filename={selectedDoc.filename}
                      markdown={selectedDoc.clean_markdown}
                      onOpenChat={() => setActiveTab("chat")}
                    />
                  </div>
                ) : (
                  <div className="bg-vault-dots rounded-2xl border border-white/[0.08] bg-[#131318] p-10 text-center shadow-obsidian">
                    <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-[#0B0B0E] text-emerald-400">
                      <Shield className="h-5 w-5" />
                    </div>
                    <h2 className="mt-4 text-sm font-semibold tracking-tight text-zinc-100">
                      Listo para optimizar tu primer documento
                    </h2>
                    <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-zinc-400">
                      Sube un archivo PDF, DOCX, XLSX o PPTX para convertirlo en
                      Markdown limpio con 0 tokens de IA y medir el ahorro real
                      con <code className="font-mono text-zinc-200">tiktoken</code>.
                    </p>
                    <div className="mt-5 flex flex-wrap items-center justify-center gap-2 font-mono text-[11px] text-zinc-300">
                      <span className="rounded-lg border border-white/10 bg-[#0B0B0E] px-2.5 py-1">
                        1. Validación Magic Bytes
                      </span>
                      <span className="rounded-lg border border-white/10 bg-[#0B0B0E] px-2.5 py-1">
                        2. Parseo 0-Tokens
                      </span>
                      <span className="rounded-lg border border-white/10 bg-[#0B0B0E] px-2.5 py-1">
                        3. Indexación RAG
                      </span>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <RagChatPanel
                documents={documents}
                onDocumentIndexed={() => loadHistory(selectedDoc?.id)}
                onAuthError={handleAuthError}
              />
            )}
          </div>

          {/* Mobile / Tablet Vault History Card */}
          <div className="mt-6 lg:hidden">
            <DocumentHistory
              variant="card"
              documents={documents}
              selectedId={selectedDoc?.id ?? null}
              onSelect={handleSelectDocument}
              onDelete={handleDeleteDocument}
            />
          </div>
        </main>
      </div>
    </div>
  );
}
