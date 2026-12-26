-- SQLBook: Code

BEGIN;

-- Required extensions
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS vector;

-- 1. CHAT SESSIONS
CREATE TABLE IF NOT EXISTS chat_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title VARCHAR(255) DEFAULT 'New Chat',
    status VARCHAR(20) NOT NULL DEFAULT 'active',
    message_count INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT chat_sessions_status_check
        CHECK (status IN ('active', 'archived', 'deleted')),

    CONSTRAINT chat_sessions_message_count_check
        CHECK (message_count >= 0)
);

CREATE INDEX IF NOT EXISTS chat_sessions_updated_idx
ON chat_sessions(updated_at DESC);

CREATE INDEX IF NOT EXISTS chat_sessions_status_idx
ON chat_sessions(status);


-- 2. CHAT MESSAGES
CREATE TABLE IF NOT EXISTS chat_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id UUID NOT NULL
        REFERENCES chat_sessions(id) ON DELETE CASCADE,
    role VARCHAR(30) NOT NULL,
    content TEXT NOT NULL,
    metadata JSONB NOT NULL DEFAULT '{}'::JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT chat_messages_role_check
        CHECK (role IN ('system', 'user', 'assistant', 'tool'))
);

CREATE INDEX IF NOT EXISTS chat_messages_session_created_idx
ON chat_messages(session_id, created_at ASC);

CREATE INDEX IF NOT EXISTS chat_messages_role_idx
ON chat_messages(role);


-- 3. ACTIVITY EVENTS
CREATE TABLE IF NOT EXISTS activity_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    category VARCHAR(100) NOT NULL,
    action VARCHAR(255) NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'success',
    details JSONB NOT NULL DEFAULT '{}'::JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS activity_events_created_idx
ON activity_events(created_at DESC);

CREATE INDEX IF NOT EXISTS activity_events_category_idx
ON activity_events(category);

CREATE INDEX IF NOT EXISTS activity_events_status_idx
ON activity_events(status);


-- 4. RAG DOCUMENTS
CREATE TABLE IF NOT EXISTS rag_documents (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    filename VARCHAR(500) NOT NULL,
    mime_type VARCHAR(150),
    file_size BIGINT NOT NULL DEFAULT 0,
    chunk_count INTEGER NOT NULL DEFAULT 0,
    status VARCHAR(30) NOT NULL DEFAULT 'processing',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT rag_documents_status_check
        CHECK (status IN ('processing', 'ready', 'failed', 'deleting')),

    CONSTRAINT rag_documents_file_size_check
        CHECK (file_size >= 0),

    CONSTRAINT rag_documents_chunk_count_check
        CHECK (chunk_count >= 0)
);

CREATE INDEX IF NOT EXISTS rag_documents_created_idx
ON rag_documents(created_at DESC);

CREATE INDEX IF NOT EXISTS rag_documents_status_idx
ON rag_documents(status);


-- 5. RAG CHUNKS
CREATE TABLE IF NOT EXISTS rag_chunks (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    document_id BIGINT NOT NULL
        REFERENCES rag_documents(id) ON DELETE CASCADE,
    chunk_index INTEGER NOT NULL,
    content TEXT NOT NULL,
    embedding VECTOR(384) NOT NULL,
    metadata JSONB NOT NULL DEFAULT '{}'::JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT rag_chunks_document_index_unique
        UNIQUE(document_id, chunk_index),

    CONSTRAINT rag_chunks_index_check
        CHECK (chunk_index >= 0)
);

CREATE INDEX IF NOT EXISTS rag_chunks_document_idx
ON rag_chunks(document_id);

CREATE INDEX IF NOT EXISTS rag_chunks_embedding_idx
ON rag_chunks
USING hnsw (embedding vector_cosine_ops);

COMMIT;
