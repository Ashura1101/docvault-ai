-- ==============================================================================
-- DocVault AI - Initial Database Schema & Row Level Security (RLS)
-- Compatible with PostgreSQL 16 + pgvector and Supabase
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS vector;

-- Helper function to safely read the authenticated app user ID from session config.
-- The backend sets this per transaction via:
--   SELECT set_config('app.current_user_id', '<uuid>', true);
CREATE OR REPLACE FUNCTION public.current_app_user_id()
RETURNS UUID
LANGUAGE sql
STABLE
AS $$
    SELECT NULLIF(current_setting('app.current_user_id', true), '')::uuid;
$$;

-- ------------------------------------------------------------------------------
-- 1. Users
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ------------------------------------------------------------------------------
-- 2. Documents
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    filename TEXT NOT NULL,
    file_type TEXT NOT NULL CHECK (file_type IN ('pdf', 'docx', 'xlsx', 'pptx')),
    file_size_bytes INTEGER NOT NULL CHECK (file_size_bytes > 0 AND file_size_bytes <= 10485760),
    raw_char_count INTEGER NOT NULL DEFAULT 0,
    clean_char_count INTEGER NOT NULL DEFAULT 0,
    raw_token_count INTEGER NOT NULL DEFAULT 0,
    clean_token_count INTEGER NOT NULL DEFAULT 0,
    clean_markdown TEXT NOT NULL,
    estimated_tokens_saved INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_documents_user_created
    ON public.documents (user_id, created_at DESC);

-- ------------------------------------------------------------------------------
-- 3. Document Chunks (Prepared for Phase 2 RAG)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.document_chunks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id UUID NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    chunk_index INTEGER NOT NULL,
    content TEXT NOT NULL,
    token_count INTEGER NOT NULL,
    embedding vector(768) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (document_id, chunk_index)
);

CREATE INDEX IF NOT EXISTS idx_document_chunks_user_doc
    ON public.document_chunks (user_id, document_id);

CREATE INDEX IF NOT EXISTS idx_document_chunks_embedding_hnsw
    ON public.document_chunks USING hnsw (embedding vector_cosine_ops);

-- ------------------------------------------------------------------------------
-- 4. Chat Messages (Prepared for Phase 2 RAG)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.chat_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    document_id UUID NULL REFERENCES public.documents(id) ON DELETE SET NULL,
    role TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'system')),
    content TEXT NOT NULL,
    tokens_used INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_chat_messages_user_created
    ON public.chat_messages (user_id, created_at DESC);

-- ==============================================================================
-- Row Level Security (Multi-Tenant Isolation)
-- ==============================================================================

ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.documents FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS documents_tenant_select ON public.documents;
CREATE POLICY documents_tenant_select ON public.documents
    FOR SELECT
    USING (user_id = public.current_app_user_id());

DROP POLICY IF EXISTS documents_tenant_insert ON public.documents;
CREATE POLICY documents_tenant_insert ON public.documents
    FOR INSERT
    WITH CHECK (user_id = public.current_app_user_id());

DROP POLICY IF EXISTS documents_tenant_update ON public.documents;
CREATE POLICY documents_tenant_update ON public.documents
    FOR UPDATE
    USING (user_id = public.current_app_user_id())
    WITH CHECK (user_id = public.current_app_user_id());

DROP POLICY IF EXISTS documents_tenant_delete ON public.documents;
CREATE POLICY documents_tenant_delete ON public.documents
    FOR DELETE
    USING (user_id = public.current_app_user_id());

-- Document Chunks RLS
ALTER TABLE public.document_chunks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_chunks FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS document_chunks_tenant_select ON public.document_chunks;
CREATE POLICY document_chunks_tenant_select ON public.document_chunks
    FOR SELECT
    USING (user_id = public.current_app_user_id());

DROP POLICY IF EXISTS document_chunks_tenant_insert ON public.document_chunks;
CREATE POLICY document_chunks_tenant_insert ON public.document_chunks
    FOR INSERT
    WITH CHECK (user_id = public.current_app_user_id());

DROP POLICY IF EXISTS document_chunks_tenant_update ON public.document_chunks;
CREATE POLICY document_chunks_tenant_update ON public.document_chunks
    FOR UPDATE
    USING (user_id = public.current_app_user_id())
    WITH CHECK (user_id = public.current_app_user_id());

DROP POLICY IF EXISTS document_chunks_tenant_delete ON public.document_chunks;
CREATE POLICY document_chunks_tenant_delete ON public.document_chunks
    FOR DELETE
    USING (user_id = public.current_app_user_id());

-- Chat Messages RLS
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_messages FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS chat_messages_tenant_select ON public.chat_messages;
CREATE POLICY chat_messages_tenant_select ON public.chat_messages
    FOR SELECT
    USING (user_id = public.current_app_user_id());

DROP POLICY IF EXISTS chat_messages_tenant_insert ON public.chat_messages;
CREATE POLICY chat_messages_tenant_insert ON public.chat_messages
    FOR INSERT
    WITH CHECK (user_id = public.current_app_user_id());

DROP POLICY IF EXISTS chat_messages_tenant_update ON public.chat_messages;
CREATE POLICY chat_messages_tenant_update ON public.chat_messages
    FOR UPDATE
    USING (user_id = public.current_app_user_id())
    WITH CHECK (user_id = public.current_app_user_id());

DROP POLICY IF EXISTS chat_messages_tenant_delete ON public.chat_messages;
CREATE POLICY chat_messages_tenant_delete ON public.chat_messages
    FOR DELETE
    USING (user_id = public.current_app_user_id());

-- ==============================================================================
-- Optional Hardening for Supabase / Production:
-- By default, the 'postgres' superuser has BYPASSRLS. To enforce RLS even at
-- the connection level, create a dedicated non-superuser role without BYPASSRLS:
--
--   CREATE ROLE docvault_app LOGIN PASSWORD '<STRONG_PASSWORD>' NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
--   GRANT USAGE ON SCHEMA public TO docvault_app;
--   GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO docvault_app;
--   GRANT EXECUTE ON FUNCTION public.current_app_user_id() TO docvault_app;
-- ==============================================================================
