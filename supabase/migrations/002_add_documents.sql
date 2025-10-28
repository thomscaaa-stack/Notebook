-- ============================================
-- Document Upload Feature Migration
-- Version: 002
-- Description: Extends the notes system to support file uploads (PDF, DOCX, XLSX, PPTX, TXT)
-- ============================================

-- ============================================
-- Step 1: Extend notes table to support documents
-- ============================================

-- Add type column to distinguish between notes and uploaded documents
ALTER TABLE notes
ADD COLUMN type TEXT NOT NULL DEFAULT 'note' CHECK (type IN ('note', 'document'));

-- Add file-specific metadata columns
ALTER TABLE notes
ADD COLUMN file_type TEXT CHECK (file_type IN ('pdf', 'docx', 'xlsx', 'pptx', 'txt', 'doc', 'xls', 'ppt')),
ADD COLUMN file_url TEXT,
ADD COLUMN original_filename TEXT,
ADD COLUMN file_size_bytes BIGINT,
ADD COLUMN extraction_status TEXT DEFAULT 'pending' CHECK (extraction_status IN ('pending', 'success', 'failed', 'partial'));

-- Add index on type for filtering
CREATE INDEX IF NOT EXISTS idx_notes_type ON notes(type);

-- Add index on file_type for filtering by document type
CREATE INDEX IF NOT EXISTS idx_notes_file_type ON notes(file_type) WHERE type = 'document';

-- Add index on extraction_status to find failed extractions
CREATE INDEX IF NOT EXISTS idx_notes_extraction_status ON notes(extraction_status) WHERE type = 'document';

-- Add composite index for common queries (type + created_at)
CREATE INDEX IF NOT EXISTS idx_notes_type_created_at ON notes(type, created_at DESC);

-- Add comment to clarify the schema extension
COMMENT ON COLUMN notes.type IS 'Type of entry: "note" for user-created notes, "document" for uploaded files';
COMMENT ON COLUMN notes.file_type IS 'File extension of uploaded document (pdf, docx, xlsx, pptx, txt)';
COMMENT ON COLUMN notes.file_url IS 'Supabase Storage URL to the original file';
COMMENT ON COLUMN notes.original_filename IS 'Original filename as uploaded by user';
COMMENT ON COLUMN notes.file_size_bytes IS 'Size of uploaded file in bytes';
COMMENT ON COLUMN notes.extraction_status IS 'Status of text extraction: pending, success, failed, or partial';

-- ============================================
-- Step 2: Create Supabase Storage Bucket
-- ============================================

-- Note: Storage buckets are typically created via Supabase Dashboard or CLI
-- But we can insert the bucket configuration directly
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'documents',
  'documents',
  false,  -- Not public by default
  10485760,  -- 10MB limit
  ARRAY[
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',  -- .docx
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',  -- .xlsx
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',  -- .pptx
    'application/msword',  -- .doc
    'application/vnd.ms-excel',  -- .xls
    'application/vnd.ms-powerpoint',  -- .ppt
    'text/plain'
  ]
)
ON CONFLICT (id) DO NOTHING;

-- ============================================
-- Step 3: Storage Policies (Permissive for MVP)
-- ============================================

-- Allow all authenticated users to upload files
-- Note: Update these policies when you add authentication
CREATE POLICY "Allow public uploads to documents bucket"
ON storage.objects FOR INSERT
WITH CHECK (bucket_id = 'documents');

-- Allow all authenticated users to read files
CREATE POLICY "Allow public reads from documents bucket"
ON storage.objects FOR SELECT
USING (bucket_id = 'documents');

-- Allow all authenticated users to update their files
CREATE POLICY "Allow public updates to documents bucket"
ON storage.objects FOR UPDATE
USING (bucket_id = 'documents');

-- Allow all authenticated users to delete files
CREATE POLICY "Allow public deletes from documents bucket"
ON storage.objects FOR DELETE
USING (bucket_id = 'documents');

-- ============================================
-- Step 4: Update trigger to handle documents
-- ============================================

-- The existing update_updated_at_column trigger will work for documents too
-- No changes needed - it's already set up on the notes table

-- ============================================
-- Step 5: Create helper function to clean up storage when document is deleted
-- ============================================

CREATE OR REPLACE FUNCTION delete_document_storage()
RETURNS TRIGGER AS $$
BEGIN
  -- If this was a document with a file, delete it from storage
  IF OLD.type = 'document' AND OLD.file_url IS NOT NULL THEN
    -- Extract the path from the file_url
    -- file_url format: https://[project].supabase.co/storage/v1/object/public/documents/[path]
    -- We need to delete from storage.objects where name matches the path
    DELETE FROM storage.objects
    WHERE bucket_id = 'documents'
    AND name = substring(OLD.file_url from 'documents/(.*)$');
  END IF;
  RETURN OLD;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create trigger to auto-delete storage files when document is deleted
DROP TRIGGER IF EXISTS cleanup_document_storage ON notes;
CREATE TRIGGER cleanup_document_storage
  BEFORE DELETE ON notes
  FOR EACH ROW
  EXECUTE FUNCTION delete_document_storage();

-- ============================================
-- Step 6: Create view for easy document querying
-- ============================================

CREATE OR REPLACE VIEW documents AS
SELECT
  id,
  title,
  content as extracted_text,
  file_type,
  file_url,
  original_filename,
  file_size_bytes,
  extraction_status,
  tags,
  created_at,
  updated_at
FROM notes
WHERE type = 'document';

COMMENT ON VIEW documents IS 'Filtered view showing only uploaded documents';

-- ============================================
-- Step 7: Create view for notes only (backward compatibility)
-- ============================================

CREATE OR REPLACE VIEW user_notes AS
SELECT
  id,
  title,
  content,
  tags,
  created_at,
  updated_at
FROM notes
WHERE type = 'note';

COMMENT ON VIEW user_notes IS 'Filtered view showing only user-created notes';

-- ============================================
-- Verification Queries
-- ============================================

-- Check that columns were added
SELECT column_name, data_type, is_nullable, column_default
FROM information_schema.columns
WHERE table_name = 'notes'
AND column_name IN ('type', 'file_type', 'file_url', 'original_filename', 'file_size_bytes', 'extraction_status')
ORDER BY ordinal_position;

-- Check that indexes were created
SELECT indexname, indexdef
FROM pg_indexes
WHERE tablename = 'notes'
AND indexname LIKE 'idx_notes_%'
ORDER BY indexname;

-- Check storage bucket exists
SELECT id, name, public, file_size_limit
FROM storage.buckets
WHERE id = 'documents';

-- Check storage policies
SELECT policyname, cmd, qual
FROM pg_policies
WHERE tablename = 'objects'
AND schemaname = 'storage';

-- ============================================
-- Sample Data (Optional - for testing)
-- ============================================

-- Uncomment to insert a sample document:
-- INSERT INTO notes (title, content, type, file_type, original_filename, extraction_status, tags) VALUES
-- ('Sample PDF Document', 'This is extracted text from a PDF file...', 'document', 'pdf', 'sample.pdf', 'success', ARRAY['sample', 'test']);
