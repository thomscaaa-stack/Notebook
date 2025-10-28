-- ============================================
-- Vector Search Function for RAG
-- ============================================
-- This function performs cosine similarity search on embeddings
-- to find the most relevant note/document chunks for a given query.
--
-- Usage:
--   SELECT * FROM search_similar_chunks('[0.1, 0.2, ...]'::vector, 5);
--
-- Returns:
--   - note_id: UUID of the note/document
--   - note_title: Title of the note/document
--   - chunk_text: The relevant text chunk
--   - similarity: Cosine similarity score (1 = perfect match, 0 = no match)
-- ============================================

CREATE OR REPLACE FUNCTION search_similar_chunks(
  query_embedding vector(1536),
  match_count int DEFAULT 5
)
RETURNS TABLE (
  note_id uuid,
  note_title text,
  chunk_text text,
  similarity float
)
LANGUAGE sql STABLE
AS $$
  SELECT
    ne.note_id,
    n.title as note_title,
    ne.chunk_text,
    1 - (ne.embedding <=> query_embedding) as similarity
  FROM note_embeddings ne
  JOIN notes n ON ne.note_id = n.id
  ORDER BY ne.embedding <=> query_embedding
  LIMIT match_count;
$$;

-- Add helpful comment
COMMENT ON FUNCTION search_similar_chunks IS
  'Performs vector similarity search on note embeddings using cosine distance. Returns most relevant chunks with their source note metadata.';
