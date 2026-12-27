"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Database,
  Eye,
  EyeOff,
  FileCode2,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

import { ApiError, getMe, getStoredToken, login, register } from "@/lib/api";

interface AuthFormProps {
  mode: "login" | "register";
}

export function AuthForm({ mode }: AuthFormProps) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);

  const isRegister = mode === "register";

  useEffect(() => {
    let active = true;

    async function verifyExistingSession() {
      const token = getStoredToken();
      if (!token) {
        if (active) setCheckingSession(false);
        return;
      }

      try {
        await getMe();
        if (!active) return;
        router.replace("/");
      } catch {
        if (active) setCheckingSession(false);
      }
    }

    verifyExistingSession();
    return () => {
      active = false;
    };
  }, [router]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setLoading(true);

    try {
      if (isRegister) {
        await register(email.trim(), password, rememberMe);
      } else {
        await login(email.trim(), password, rememberMe);
      }
      router.push("/");
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("No se pudo conectar con el servidor de DocVault AI.");
      }
    } finally {
      setLoading(false);
    }
  }

  if (checkingSession) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#09090B]">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/15 text-emerald-400 shadow-obsidian">
          <ShieldCheck className="h-5 w-5" />
        </div>
        <div className="flex items-center gap-2 text-xs font-medium text-zinc-400">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-400" />
          Verificando sesión guardada...
        </div>
      </div>
    );
  }

  return (
    <div className="grid min-h-screen bg-[#09090B] lg:grid-cols-12">
      {/* Left dark Obsidian column */}
      <aside className="bg-editorial-grid-dark relative hidden flex-col justify-between overflow-hidden border-r border-white/[0.08] bg-[#09090B] p-10 text-white lg:col-span-6 lg:flex xl:col-span-5 xl:p-12">
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-emerald-500/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-sky-500/10 blur-3xl" />

        {/* Brand Header */}
        <div className="relative z-10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/15 text-emerald-400">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <span className="text-base font-semibold tracking-tight text-zinc-100">
              DocVault AI
            </span>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 font-mono text-[11px] font-medium text-emerald-300">
            <Sparkles className="h-3 w-3" />
            0-Tokens · RAG Privado
          </span>
        </div>

        {/* Editorial Headline & Specimen */}
        <div className="relative z-10 my-10 space-y-8">
          <div className="space-y-4">
            <p className="font-mono text-[11px] uppercase tracking-widest text-zinc-400">
              Bóveda documental multi-tenant
            </p>
            <h1 className="text-3xl font-semibold leading-[1.15] tracking-tight text-zinc-100 xl:text-[34px]">
              Documentos complejos a Markdown limpio, sin gastar tokens.
            </h1>
            <p className="max-w-md text-sm leading-relaxed text-zinc-400">
              Convierte PDF, DOCX, XLSX y PPTX localmente con verificación binaria
              estricta y consulta tu bóveda aislada mediante RAG vectorial.
            </p>
          </div>

          <ul className="space-y-3 text-xs text-zinc-300">
            <li className="flex items-start gap-3">
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-white/10 bg-white/5 text-emerald-400">
                <FileCode2 className="h-3.5 w-3.5" />
              </span>
              <span>
                <strong className="font-medium text-zinc-100">Extracción 0-Tokens:</strong>{" "}
                parseo estructural con métricas exactas de ahorro en{" "}
                <code className="font-mono text-zinc-200">tiktoken</code>.
              </span>
            </li>
            <li className="flex items-start gap-3">
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-white/10 bg-white/5 text-emerald-400">
                <ShieldCheck className="h-3.5 w-3.5" />
              </span>
              <span>
                <strong className="font-medium text-zinc-100">Seguridad por diseño:</strong>{" "}
                Magic Bytes, bloqueo de macros VBA, PII Redaction y Row Level Security.
              </span>
            </li>
            <li className="flex items-start gap-3">
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-white/10 bg-white/5 text-sky-400">
                <Database className="h-3.5 w-3.5" />
              </span>
              <span>
                <strong className="font-medium text-zinc-100">RAG Top-4 verificable:</strong>{" "}
                búsqueda coseno en <code className="font-mono text-zinc-200">pgvector</code> con citas por fragmento.
              </span>
            </li>
          </ul>

          {/* Specimen card */}
          <div className="rounded-2xl border border-white/10 bg-[#131318]/90 p-4 backdrop-blur">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] font-medium text-zinc-200">
                  PDF
                </span>
                <span className="font-mono text-xs text-zinc-200">
                  informe_financiero.pdf
                </span>
              </div>
              <span className="rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-emerald-300">
                -68% tokens
              </span>
            </div>

            <div className="mt-3.5 space-y-1.5">
              <div className="flex items-center justify-between font-mono text-[11px] text-zinc-400">
                <span>Contexto limpio vs. bruto</span>
                <span className="tabular-nums text-zinc-200">
                  4,120 / 12,890 tokens
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                <div className="h-full w-[32%] rounded-full bg-emerald-400" />
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-white/10 pt-3 font-mono text-[10px] text-zinc-400">
              <span className="rounded border border-white/10 bg-white/5 px-2 py-0.5 text-emerald-300">
                0 tokens IA
              </span>
              <span className="rounded border border-white/10 bg-white/5 px-2 py-0.5 text-zinc-300">
                Magic Bytes OK
              </span>
              <span className="rounded border border-white/10 bg-white/5 px-2 py-0.5 text-sky-300">
                RLS Aislado
              </span>
            </div>
          </div>
        </div>

        {/* Footer Stack */}
        <div className="relative z-10 flex items-center justify-between border-t border-white/10 pt-5 font-mono text-[11px] text-zinc-500">
          <span>PostgreSQL pgvector · RLS · FastAPI</span>
          <span>≤ 10 MB</span>
        </div>
      </aside>

      {/* Right dark auth column */}
      <main className="relative flex flex-col items-center justify-center overflow-hidden bg-[#0B0B0F] px-5 py-10 sm:px-8 lg:col-span-6 xl:col-span-7">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-[radial-gradient(ellipse_at_top,rgba(16,185,129,0.08),transparent_70%)]" />

        <div className="relative z-10 w-full max-w-[420px] animate-fade-in">
          {/* Mobile brand header */}
          <div className="mb-6 flex items-center justify-between lg:hidden">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/15 text-emerald-400">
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
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#131318] p-7 shadow-obsidian-lg sm:p-8">
            {/* Mode Switch Tabs */}
            <div className="mb-6 grid grid-cols-2 rounded-xl border border-white/[0.08] bg-[#0B0B0E] p-1">
              <Link
                href="/login"
                className={`rounded-lg py-1.5 text-center text-xs font-medium transition ${
                  !isRegister
                    ? "bg-white/10 text-white shadow-obsidian"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                Iniciar sesión
              </Link>
              <Link
                href="/register"
                className={`rounded-lg py-1.5 text-center text-xs font-medium transition ${
                  isRegister
                    ? "bg-white/10 text-white shadow-obsidian"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                Crear cuenta
              </Link>
            </div>

            <div className="mb-6">
              <h2 className="text-xl font-semibold tracking-tight text-zinc-100">
                {isRegister ? "Crea tu bóveda privada" : "Bienvenido de nuevo"}
              </h2>
              <p className="mt-1 text-xs text-zinc-400">
                {isRegister
                  ? "Espacio aislado por usuario con cifrado JWT y Row Level Security."
                  : "Accede a tus documentos extraídos y tu asistente RAG privado."}
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="email"
                  className="mb-1.5 block text-[11px] font-medium uppercase tracking-wider text-zinc-400"
                >
                  Correo electrónico
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-zinc-500" />
                  <input
                    id="email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nombre@empresa.com"
                    className="w-full rounded-xl border border-white/10 bg-[#0B0B0E] py-2.5 pl-9 pr-3 text-sm text-zinc-100 outline-none transition placeholder:text-zinc-500 focus:border-emerald-500/60 focus:ring-2 focus:ring-emerald-500/15"
                  />
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label
                    htmlFor="password"
                    className="block text-[11px] font-medium uppercase tracking-wider text-zinc-400"
                  >
                    Contraseña
                  </label>
                  {isRegister && (
                    <span className="font-mono text-[11px] text-zinc-500">
                      Mín. 8 caracteres
                    </span>
                  )}
                </div>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-zinc-500" />
                  <input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={isRegister ? 8 : 1}
                    maxLength={72}
                    autoComplete={isRegister ? "new-password" : "current-password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-xl border border-white/10 bg-[#0B0B0E] py-2.5 pl-9 pr-10 text-sm text-zinc-100 outline-none transition placeholder:text-zinc-500 focus:border-emerald-500/60 focus:ring-2 focus:ring-emerald-500/15"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Ocultar contraseña" : "Ver contraseña"}
                    className="absolute right-2.5 top-2 rounded-md p-1 text-zinc-500 transition hover:text-zinc-300"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-white/[0.08] bg-[#0B0B0E]/80 px-3 py-2.5 transition hover:border-white/15">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="mt-0.5 h-3.5 w-3.5 rounded border-white/20 bg-[#09090B] text-emerald-500 accent-emerald-500"
                />
                <span className="leading-tight">
                  <span className="block text-xs font-medium text-zinc-200">
                    Mantener sesión iniciada (3 días de inactividad)
                  </span>
                  <span className="mt-0.5 block text-[11px] text-zinc-500">
                    Se renueva automáticamente cada vez que vuelves a usar la app.
                  </span>
                </span>
              </label>

              {error && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-300"
                >
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 py-2.5 text-sm font-semibold text-zinc-950 shadow-glow-emerald transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Procesando...
                  </>
                ) : (
                  <>
                    {isRegister ? "Crear cuenta segura" : "Entrar a la bóveda"}
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </form>

            <p className="mt-6 text-center text-xs text-zinc-400">
              {isRegister ? "¿Ya tienes cuenta? " : "¿Aún no tienes cuenta? "}
              <Link
                href={isRegister ? "/login" : "/register"}
                className="font-semibold text-emerald-400 underline-offset-4 hover:text-emerald-300 hover:underline"
              >
                {isRegister ? "Inicia sesión" : "Regístrate aquí"}
              </Link>
            </p>
          </div>

          <p className="mt-4 text-center font-mono text-[11px] text-zinc-500">
            Aislamiento RLS por usuario · Validación Magic Bytes · Cero texto expuesto sin permiso
          </p>
        </div>
      </main>
    </div>
  );
}
