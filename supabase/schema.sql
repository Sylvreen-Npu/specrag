-- Enable pgvector extension in Supabase PostgreSQL
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS spec_documents (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  filename TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Technical Manual',
  page_count INTEGER NOT NULL DEFAULT 1,
  chunk_count INTEGER NOT NULL DEFAULT 0,
  summary TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS spec_chunks (
  id TEXT PRIMARY KEY,
  doc_id TEXT NOT NULL REFERENCES spec_documents(id) ON DELETE CASCADE,
  doc_title TEXT NOT NULL,
  page_number INTEGER NOT NULL,
  chunk_index INTEGER NOT NULL,
  section_heading TEXT NOT NULL,
  content TEXT NOT NULL,
  token_count INTEGER NOT NULL DEFAULT 0,
  embedding VECTOR(256) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_spec_chunks_doc_id ON spec_chunks (doc_id);
CREATE INDEX IF NOT EXISTS idx_spec_chunks_embedding
  ON spec_chunks USING ivfflat (embedding vector_cosine_ops)
  WITH (lists = 50);

CREATE OR REPLACE FUNCTION match_spec_chunks(
  query_embedding VECTOR(256),
  match_count INT DEFAULT 5,
  filter_doc_id TEXT DEFAULT NULL
)
RETURNS TABLE (
  id TEXT,
  doc_id TEXT,
  doc_title TEXT,
  page_number INT,
  chunk_index INT,
  section_heading TEXT,
  content TEXT,
  token_count INT,
  similarity FLOAT
)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT
    c.id,
    c.doc_id,
    c.doc_title,
    c.page_number,
    c.chunk_index,
    c.section_heading,
    c.content,
    c.token_count,
    1 - (c.embedding <=> query_embedding) AS similarity
  FROM spec_chunks c
  WHERE filter_doc_id IS NULL OR c.doc_id = filter_doc_id
  ORDER BY c.embedding <=> query_embedding
  LIMIT match_count;
END;
$$;
