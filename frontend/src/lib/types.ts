export interface User {
  id: string;
  email: string;
  created_at: string;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface DocumentSummary {
  id: string;
  filename: string;
  file_type: "pdf" | "docx" | "xlsx" | "pptx";
  file_size_bytes: number;
  raw_char_count: number;
  clean_char_count: number;
  raw_token_count: number;
  clean_token_count: number;
  estimated_tokens_saved: number;
  savings_percentage: number;
  chunks_count: number;
  is_indexed: boolean;
  created_at: string;
}

export interface DocumentDetail extends DocumentSummary {
  clean_markdown: string;
}

export interface DocumentListResponse {
  items: DocumentSummary[];
  total: number;
}

export interface DocumentIndexResponse {
  document_id: string;
  chunks_indexed: number;
  embedding_provider: string;
}

export interface ChatRequest {
  question: string;
  document_id?: string | null;
  redact_pii?: boolean;
}

export interface ChatSource {
  document_id: string;
  filename: string;
  chunk_index: number;
  excerpt: string;
  similarity_score: number;
}

export interface ChatResponse {
  answer: string;
  sources: ChatSource[];
  tokens_used: number;
  prompt_tokens: number;
  completion_tokens: number;
  provider: string;
  model: string;
  pii_redacted: boolean;
  pii_redactions_count: number;
  created_at: string;
}

export interface ChatHistoryItem {
  id: string;
  document_id: string | null;
  role: "user" | "assistant" | "system";
  content: string;
  tokens_used: number;
  created_at: string;
}

export interface ChatHistoryResponse {
  items: ChatHistoryItem[];
  total: number;
}
