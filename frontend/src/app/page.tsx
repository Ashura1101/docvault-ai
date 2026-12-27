"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Database,
  FileCode2,
  Loader2,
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
        const profile = await getMe();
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

  if (isInitializing) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#F9F9F8]">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#09090B] text-white shadow-editorial">
          <ShieldCheck className="h-5 w-5" />
        </div>
        <div className="flex items-center gap-2 text-xs font-medium text-zinc-600">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-zinc-900" />
          Cargando bóveda segura...
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F9F9F8]">
      <Navbar
        userEmail={user?.email ?? null}
        onLogout={handleLogout}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        indexedCount={indexedCount}
      />

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:py-8">
        {/* Mobile Tab Switcher */}
        <div className="mb-5 grid grid-cols-2 rounded-xl border border-zinc-200/90 bg-white p-1 shadow-editorial md:hidden">
          <button
            type="button"
            onClick={() => setActiveTab("extract")}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition ${
              activeTab === "extract"
                ? "bg-[#09090B] text-white"
                : "text-zinc-600 hover:text-zinc-950"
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
                ? "bg-[#09090B] text-white"
                : "text-zinc-600 hover:text-zinc-950"
            }`}
          >
            <MessageSquareText className="h-3.5 w-3.5" />
            Chat RAG ({indexedCount})
          </button>
        </div>

        {/* Workspace Editorial Header */}
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-zinc-200/80 pb-5">
          <div>
            <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-zinc-500">
              {activeTab === "extract"
                ? "Pipeline de extracción local"
                : "Consulta vectorial multi-tenant"}
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-950">
              {activeTab === "extract"
                ? "Extractor 0-Tokens"
                : "Preguntar a mis documentos"}
            </h1>
            <p className="mt-1 text-xs text-zinc-500">
              {activeTab === "extract"
                ? "Normaliza documentos corporativos a Markdown estructurado antes de enviarlos a un LLM."
                : "Recupera Top-4 fragmentos en pgvector aislados por usuario con citas verificables."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeTab === "extract" && documents.length > 0 && (
              <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-200/90 bg-emerald-50/80 px-3 py-1.5 text-xs">
                <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
                <span className="text-emerald-900">
                  Ahorro acumulado:{" "}
                  <strong className="font-mono font-semibold tabular-nums">
                    {totalSavedTokens.toLocaleString()}
                  </strong>{" "}
                  tokens
                </span>
              </div>
            )}

            {activeTab === "chat" && (
              <div className="inline-flex items-center gap-2 rounded-xl border border-zinc-200/90 bg-white px-3 py-1.5 text-xs text-zinc-700 shadow-editorial">
                <Database className="h-3.5 w-3.5 text-blue-600" />
                <span className="font-mono tabular-nums">
                  {indexedCount}/{documents.length}
                </span>
                <span>documentos indexados</span>
              </div>
            )}
          </div>
        </div>

        {/* Main 12-col Grid */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-8">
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
                  <div className="bg-editorial-grid-light rounded-2xl border border-zinc-200/90 bg-white p-10 text-center shadow-editorial">
                    <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-zinc-200 bg-zinc-50 text-zinc-500">
                      <Shield className="h-5 w-5" />
                    </div>
                    <h2 className="mt-4 text-sm font-semibold tracking-tight text-zinc-950">
                      Listo para optimizar tu primer documento
                    </h2>
                    <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-zinc-500">
                      Sube un archivo PDF, DOCX, XLSX o PPTX para convertirlo en
                      Markdown limpio con 0 tokens de IA y medir el ahorro real
                      con <code className="font-mono text-zinc-700">tiktoken</code>.
                    </p>
                    <div className="mt-5 flex flex-wrap items-center justify-center gap-2 font-mono text-[11px] text-zinc-600">
                      <span className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1">
                        1. Validación Magic Bytes
                      </span>
                      <span className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1">
                        2. Parseo 0-Tokens
                      </span>
                      <span className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1">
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

          <div className="lg:col-span-4">
            <div className="lg:sticky lg:top-20">
              <DocumentHistory
                documents={documents}
                selectedId={selectedDoc?.id ?? null}
                onSelect={handleSelectDocument}
                onDelete={handleDeleteDocument}
              />
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
