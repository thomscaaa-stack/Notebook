/**
 * Vector Search RPC Function (Optional)
 *
 * This function provides more efficient vector similarity search.
 * Run this in Supabase SQL Editor for better performance.
 *
 * The API will fall back to direct queries if this function doesn't exist.
 */

CREATE OR REPLACE FUNCTION search_similar_chunks(
  query_embedding vector(1536),
  match_count integer DEFAULT 5
)
RETURNS TABLE (
  note_id uuid,
  note_title text,
  chunk_text text,
  similarity float
)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT
    ne.note_id,
    n.title as note_title,
    ne.chunk_text,
    1 - (ne.embedding <=> query_embedding) as similarity
  FROM note_embeddings ne
  JOIN notes n ON ne.note_id = n.id
  ORDER BY ne.embedding <=> query_embedding
  LIMIT match_count;
END;
$$;

-- Example usage:
-- SELECT * FROM search_similar_chunks('[0.1, 0.2, ...]'::vector(1536), 5);
