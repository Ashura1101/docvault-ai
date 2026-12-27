"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { FileCode2, Loader2, MessageSquareText, Shield } from "lucide-react";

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

  if (isInitializing) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="flex items-center gap-2 text-sm text-slate-600">
          <Loader2 className="h-4 w-4 animate-spin" />
          Cargando bóveda segura...
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar userEmail={user?.email ?? null} onLogout={handleLogout} />

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        <div className="mb-5 inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
          <button
            type="button"
            onClick={() => setActiveTab("extract")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition ${
              activeTab === "extract"
                ? "bg-slate-900 text-white"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <FileCode2 className="h-3.5 w-3.5" />
            Extractor 0-Tokens
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("chat")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition ${
              activeTab === "chat"
                ? "bg-slate-900 text-white"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <MessageSquareText className="h-3.5 w-3.5" />
            Preguntar a mis documentos
          </button>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-8">
            {activeTab === "extract" ? (
              <>
                <FileDropzone
                  isExtracting={isExtracting}
                  error={extractError}
                  onFileSelected={handleFileSelected}
                />

                {selectedDoc ? (
                  <div className="space-y-4">
                    <TokenStatsCards document={selectedDoc} />
                    <MarkdownPreview
                      filename={selectedDoc.filename}
                      markdown={selectedDoc.clean_markdown}
                    />
                  </div>
                ) : (
                  <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
                    <Shield className="mx-auto h-8 w-8 text-slate-300" />
                    <h2 className="mt-3 text-sm font-semibold text-slate-900">
                      Listo para optimizar tu primer documento
                    </h2>
                    <p className="mt-1 text-xs text-slate-500">
                      Sube un PDF, DOCX, XLSX o PPTX para convertirlo en Markdown limpio con 0 tokens de IA.
                    </p>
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
            <DocumentHistory
              documents={documents}
              selectedId={selectedDoc?.id ?? null}
              onSelect={handleSelectDocument}
              onDelete={handleDeleteDocument}
            />
          </div>
        </div>
      </main>
    </div>
  );
}
