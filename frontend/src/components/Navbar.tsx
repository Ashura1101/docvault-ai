"use client";

import {
  FileCode2,
  LogOut,
  MessageSquareText,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

interface NavbarProps {
  userEmail: string | null;
  onLogout: () => void;
  activeTab?: "extract" | "chat";
  onTabChange?: (tab: "extract" | "chat") => void;
  indexedCount?: number;
}

export function Navbar({
  userEmail,
  onLogout,
  activeTab = "extract",
  onTabChange,
  indexedCount = 0,
}: NavbarProps) {
  const initial = userEmail ? userEmail.trim().charAt(0).toUpperCase() : "U";

  return (
    <header className="sticky top-0 z-30 border-b border-zinc-200/90 bg-white/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        {/* Brand */}
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#09090B] text-white shadow-editorial">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold tracking-tight text-zinc-950 sm:text-base">
                DocVault AI
              </span>
              <span className="hidden items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono text-[10px] font-medium text-emerald-700 sm:inline-flex">
                <Sparkles className="h-2.5 w-2.5" />
                0-Tokens · RAG
              </span>
            </div>
            <p className="hidden text-[11px] text-zinc-500 lg:block">
              Extracción multi-formato segura y RAG privado multi-tenant
            </p>
          </div>
        </div>

        {/* Center Workspace Switcher (Desktop) */}
        {onTabChange && (
          <nav
            aria-label="Módulos del espacio de trabajo"
            className="hidden items-center rounded-xl border border-zinc-200/90 bg-zinc-100/80 p-1 md:flex"
          >
            <button
              type="button"
              onClick={() => onTabChange("extract")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                activeTab === "extract"
                  ? "bg-white text-zinc-950 shadow-editorial"
                  : "text-zinc-600 hover:text-zinc-950"
              }`}
            >
              <FileCode2 className="h-3.5 w-3.5" />
              Extractor 0-Tokens
            </button>
            <button
              type="button"
              onClick={() => onTabChange("chat")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                activeTab === "chat"
                  ? "bg-white text-zinc-950 shadow-editorial"
                  : "text-zinc-600 hover:text-zinc-950"
              }`}
            >
              <MessageSquareText className="h-3.5 w-3.5" />
              Chat RAG Privado
              {indexedCount > 0 && (
                <span className="rounded-full bg-emerald-100 px-1.5 py-0.2 font-mono text-[10px] font-semibold tabular-nums text-emerald-800">
                  {indexedCount}
                </span>
              )}
            </button>
          </nav>
        )}

        {/* User Profile & Logout */}
        {userEmail && (
          <div className="flex items-center gap-2.5">
            <div className="hidden items-center gap-2 rounded-full border border-zinc-200/90 bg-zinc-50 py-1 pl-1 pr-3 sm:flex">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-zinc-950 font-mono text-[11px] font-semibold text-white">
                {initial}
              </span>
              <span className="max-w-[180px] truncate text-xs font-medium text-zinc-700">
                {userEmail}
              </span>
            </div>

            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200/90 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 shadow-editorial transition hover:border-zinc-300 hover:bg-zinc-50 hover:text-zinc-950"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Cerrar sesión</span>
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
