import type {
  ChatHistoryResponse,
  ChatRequest,
  ChatResponse,
  DocumentDetail,
  DocumentIndexResponse,
  DocumentListResponse,
  TokenResponse,
  User,
} from "./types";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") || "http://localhost:8000";

const TOKEN_STORAGE_KEY = "docvault_access_token";

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  return (
    window.sessionStorage.getItem(TOKEN_STORAGE_KEY) ||
    window.localStorage.getItem(TOKEN_STORAGE_KEY)
  );
}

export function isPersistentSession(): boolean {
  if (typeof window === "undefined") return true;
  return window.localStorage.getItem(TOKEN_STORAGE_KEY) !== null;
}

export function setStoredToken(token: string, persist = true): void {
  if (typeof window === "undefined") return;
  if (persist) {
    window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
  } else {
    window.sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

export function clearStoredToken(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  requireAuth = false
): Promise<T> {
  const headers = new Headers(options.headers);
  if (requireAuth) {
    const token = getStoredToken();
    if (!token) {
      throw new ApiError("Sesión no iniciada.", 401);
    }
    headers.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  if (!response.ok) {
    let detail = `Error HTTP ${response.status}`;
    try {
      const data = await response.json();
      if (typeof data?.detail === "string") {
        detail = data.detail;
      }
    } catch {
      // Fallback to status text when body is not JSON.
    }

    if (response.status === 401 && requireAuth) {
      clearStoredToken();
    }
    throw new ApiError(detail, response.status);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

export async function register(
  email: string,
  password: string,
  rememberMe = true
): Promise<TokenResponse> {
  const res = await request<TokenResponse>("/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password, remember_me: rememberMe }),
  });
  setStoredToken(res.access_token, rememberMe);
  return res;
}

export async function login(
  email: string,
  password: string,
  rememberMe = true
): Promise<TokenResponse> {
  const res = await request<TokenResponse>("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password, remember_me: rememberMe }),
  });
  setStoredToken(res.access_token, rememberMe);
  return res;
}

export async function refreshSession(): Promise<TokenResponse> {
  const persist = isPersistentSession();
  const res = await request<TokenResponse>("/api/auth/refresh", { method: "POST" }, true);
  setStoredToken(res.access_token, persist);
  return res;
}

export async function getMe(): Promise<User> {
  return request<User>("/api/auth/me", { method: "GET" }, true);
}

export async function extractDocument(file: File): Promise<DocumentDetail> {
  const formData = new FormData();
  formData.append("file", file);
  return request<DocumentDetail>(
    "/api/documents/extract",
    {
      method: "POST",
      body: formData,
    },
    true
  );
}

export async function listDocuments(): Promise<DocumentListResponse> {
  return request<DocumentListResponse>("/api/documents", { method: "GET" }, true);
}

export async function getDocument(documentId: string): Promise<DocumentDetail> {
  return request<DocumentDetail>(`/api/documents/${documentId}`, { method: "GET" }, true);
}

export async function deleteDocument(documentId: string): Promise<void> {
  return request<void>(`/api/documents/${documentId}`, { method: "DELETE" }, true);
}

export async function indexDocument(documentId: string): Promise<DocumentIndexResponse> {
  return request<DocumentIndexResponse>(
    `/api/documents/${documentId}/index`,
    { method: "POST" },
    true
  );
}

export async function askDocuments(payload: ChatRequest): Promise<ChatResponse> {
  return request<ChatResponse>(
    "/api/chat",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
    true
  );
}

export async function getChatHistory(documentId?: string | null): Promise<ChatHistoryResponse> {
  const query = documentId ? `?document_id=${encodeURIComponent(documentId)}` : "";
  return request<ChatHistoryResponse>(`/api/chat/history${query}`, { method: "GET" }, true);
}

export async function clearChatHistory(): Promise<void> {
  return request<void>("/api/chat/history", { method: "DELETE" }, true);
}
