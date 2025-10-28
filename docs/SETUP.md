# Setup Guide

This guide will walk you through setting up the note-taking app with AI chat from scratch.

---

## Prerequisites

- **Node.js**: v18 or higher
- **npm**: v9 or higher
- **Supabase account**: [supabase.com](https://supabase.com)
- **OpenAI API key**: [platform.openai.com](https://platform.openai.com)

---

## Step 1: Clone and Install

```bash
# Navigate to project directory
cd note-ai-app

# Install dependencies
npm install
```

**Installed packages**:
- `next` - Framework
- `@supabase/supabase-js` - Database client
- `openai` - AI integration
- `react-markdown` - Markdown rendering
- `@uiw/react-textarea-code-editor` - Code editor component

---

## Step 2: Create Supabase Project

1. Go to [supabase.com](https://supabase.com)
2. Click **"New Project"**
3. Fill in:
   - **Name**: `note-ai-app` (or your choice)
   - **Database Password**: Save this! You'll need it
   - **Region**: Choose closest to you
   - **Plan**: Free tier is fine for MVP

4. Wait 2-3 minutes for project creation

---

## Step 3: Enable pgvector Extension

The `pgvector` extension is required for vector similarity search.

### Option A: Via Supabase Dashboard

1. In your Supabase project, go to **Database** → **Extensions**
2. Search for `vector`
3. Enable **`vector`** extension
4. Confirm it shows as enabled

### Option B: Via SQL Editor

1. Go to **SQL Editor**
2. Click **"New Query"**
3. Run:
   ```sql
   CREATE EXTENSION IF NOT EXISTS vector;
   ```
4. Click **Run**

**Verify**: Run `SELECT * FROM pg_extension WHERE extname = 'vector';` - should return 1 row.

---

## Step 4: Run Database Migrations

Copy the SQL below and run it in the Supabase SQL Editor (**SQL Editor** → **New Query**).

### Complete Migration Script

```sql
-- ============================================
-- Note-Taking App Database Schema
-- ============================================

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "vector";

-- ============================================
-- Table: notes
-- Purpose: Store user notes with metadata
-- ============================================

CREATE TABLE IF NOT EXISTS notes (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  title TEXT NOT NULL,
  content TEXT NOT NULL DEFAULT '',
  tags TEXT[] DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Index for sorting by creation date (most recent first)
CREATE INDEX IF NOT EXISTS idx_notes_created_at ON notes(created_at DESC);

-- GIN index for array search on tags
CREATE INDEX IF NOT EXISTS idx_notes_tags ON notes USING GIN(tags);

-- ============================================
-- Table: note_embeddings
-- Purpose: Store vector embeddings for RAG
-- ============================================

CREATE TABLE IF NOT EXISTS note_embeddings (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  note_id UUID NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
  chunk_text TEXT NOT NULL,
  chunk_index INTEGER NOT NULL,
  embedding vector(1536) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Index for fetching all chunks of a specific note
CREATE INDEX IF NOT EXISTS idx_embeddings_note_id ON note_embeddings(note_id);

-- IVFFlat index for fast vector similarity search
-- Note: This will be created after some data is inserted
-- Run this after you have at least 1000 embeddings for optimal performance
-- For now, we'll skip it (exact search is fine for MVP with few notes)
-- CREATE INDEX idx_embeddings_vector ON note_embeddings
-- USING ivfflat (embedding vector_cosine_ops)
-- WITH (lists = 100);

-- For MVP, we'll use exact search (no index needed initially)
-- When you have 1000+ notes, run the above CREATE INDEX statement

-- ============================================
-- Function: Update updated_at timestamp
-- ============================================

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
   NEW.updated_at = NOW();
   RETURN NEW;
END;
$$ language 'plpgsql';

-- Trigger to auto-update updated_at on note changes
DROP TRIGGER IF EXISTS update_notes_updated_at ON notes;
CREATE TRIGGER update_notes_updated_at
  BEFORE UPDATE ON notes
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ============================================
-- Verification Queries
-- ============================================

-- Check tables exist
SELECT table_name FROM information_schema.tables
WHERE table_schema = 'public'
AND table_name IN ('notes', 'note_embeddings');

-- Check vector extension is enabled
SELECT extname, extversion FROM pg_extension WHERE extname = 'vector';

-- ============================================
-- Sample Data (Optional - for testing)
-- ============================================

-- Uncomment to insert sample note:
-- INSERT INTO notes (title, content, tags) VALUES
--   ('Welcome Note', '# Welcome!\n\nThis is your first note.', ARRAY['welcome']);
```

### What This Creates

**Tables**:
1. `notes` - Stores your notes (title, content, tags, timestamps)
2. `note_embeddings` - Stores vector embeddings for AI search

**Indexes**:
- Fast sorting by creation date
- Tag searching with GIN index
- Vector similarity search (add later with more data)

**Triggers**:
- Auto-updates `updated_at` timestamp on every note edit

**Cascade Delete**:
- When you delete a note, all its embeddings are automatically deleted

---

## Step 5: Get Supabase Credentials

1. In Supabase dashboard, go to **Settings** → **API**
2. Copy these values:
   - **Project URL** (under "Project URL")
   - **Anon/Public key** (under "Project API keys" → `anon public`)

**Note**: The `anon` key is safe for client-side use (it's restricted by Row Level Security policies).

---

## Step 6: Get OpenAI API Key

1. Go to [platform.openai.com/api-keys](https://platform.openai.com/api-keys)
2. Click **"Create new secret key"**
3. Name it (e.g., `note-ai-app`)
4. Copy the key immediately (you won't see it again!)

**Cost estimates**:
- Embeddings: ~$0.01 per 100 notes
- GPT-4: ~$0.10 per 50 chat messages

**Tip**: Set a billing limit in OpenAI settings to avoid surprises.

---

## Step 7: Configure Environment Variables

Create a `.env.local` file in the project root:

```bash
# In the note-ai-app directory
touch .env.local
```

Add the following (replace with your actual values):

```env
# Supabase Configuration
# Get these from: Supabase Dashboard → Settings → API
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key-here

# OpenAI Configuration
# Get this from: platform.openai.com/api-keys
OPENAI_API_KEY=sk-your-openai-key-here
```

### Environment Variable Breakdown

| Variable | Prefix | Purpose | Where Used |
|----------|--------|---------|------------|
| `NEXT_PUBLIC_SUPABASE_URL` | `NEXT_PUBLIC_` | Supabase project URL | Client & Server |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `NEXT_PUBLIC_` | Public API key | Client & Server |
| `OPENAI_API_KEY` | None | OpenAI secret key | **Server only** |

**Security Note**:
- `NEXT_PUBLIC_*` variables are exposed to the browser (safe for Supabase public key)
- `OPENAI_API_KEY` stays server-side (never sent to client)

---

## Step 8: Verify Setup

Run the development server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

**Expected**:
- No errors in terminal
- Next.js default page loads (we'll replace this with our app)

---

## Step 9: Test Database Connection

Create a test file to verify Supabase connection:

```typescript
// test-db.ts
import { createClient } from '@supabase/supabase-js'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)

async function testConnection() {
  const { data, error } = await supabase.from('notes').select('*')

  if (error) {
    console.error('❌ Database connection failed:', error)
  } else {
    console.log('✅ Database connected!', data)
  }
}

testConnection()
```

Run it:
```bash
npx tsx test-db.ts
```

**Expected output**: `✅ Database connected! []` (empty array since no notes yet)

---

## Common Issues & Troubleshooting

### Issue: `relation "notes" does not exist`

**Solution**: You didn't run the migration SQL. Go back to Step 4.

### Issue: `extension "vector" does not exist`

**Solution**:
1. Go to Supabase Dashboard → Database → Extensions
2. Enable `vector` extension
3. Or run: `CREATE EXTENSION vector;`

### Issue: `Invalid API key` for OpenAI

**Solution**:
1. Check `.env.local` has correct `OPENAI_API_KEY`
2. Make sure key starts with `sk-`
3. Restart dev server after changing env vars

### Issue: `NEXT_PUBLIC_SUPABASE_URL is not defined`

**Solution**:
1. Make sure `.env.local` exists in project root
2. Variables are spelled exactly as shown
3. Restart dev server (`Ctrl+C` then `npm run dev`)

### Issue: Vector index creation fails

**Solution**:
- IVFFlat index requires data to train on
- Skip the index for MVP (exact search is fine for <1000 notes)
- Add index later when you have more data

### Issue: Rate limit errors from OpenAI

**Solution**:
- Free tier has low limits (3 requests/min)
- Upgrade to paid tier
- Or add rate limiting in your API routes

---

## Performance Optimization (After MVP)

### Adding Vector Index (for 1000+ notes)

Once you have significant data, create the IVFFlat index:

```sql
CREATE INDEX idx_embeddings_vector ON note_embeddings
USING ivfflat (embedding vector_cosine_ops)
WITH (lists = 100);
```

**Parameters**:
- `lists = 100`: Good for 10K-100K vectors
- Adjust based on data size:
  - 1K-10K vectors: lists = 10-50
  - 10K-100K vectors: lists = 100-500
  - 100K-1M vectors: lists = 1000

### Monitoring Index Usage

```sql
-- Check if index is being used
EXPLAIN ANALYZE
SELECT * FROM note_embeddings
ORDER BY embedding <=> '[0.1, 0.2, ...]'
LIMIT 5;
```

Look for `Index Scan using idx_embeddings_vector` in output.

---

## Database Backup

### Manual Backup (via Supabase)

1. Go to **Database** → **Backups**
2. Click **"Take backup now"**
3. Download when complete

### Automated Backups

- Free tier: Daily backups (7-day retention)
- Pro tier: Point-in-time recovery

---

## Step 10: Add Document Upload Support (Migration 002)

This migration adds file upload functionality, allowing users to upload PDF, Word, Excel, PowerPoint, and text files.

### Run the Migration

1. Go to **Supabase Dashboard** → **SQL Editor**
2. Click **"New Query"**
3. Copy and paste the entire contents of `/supabase/migrations/002_add_documents.sql`
4. Click **"Run"** (or press Cmd/Ctrl + Enter)

**What this migration does**:
- ✅ Extends `notes` table with document support columns
- ✅ Creates Storage bucket for uploaded files (10MB limit)
- ✅ Sets up Storage policies for file access
- ✅ Creates helper views for querying documents
- ✅ Adds automatic cleanup when documents are deleted

### Set Up Supabase Storage Bucket

The migration creates the storage bucket automatically via SQL. To verify or configure it manually:

1. Go to **Storage** in your Supabase dashboard
2. You should see a **`documents`** bucket
3. Click on it to verify settings:
   - **Public**: No (private by default)
   - **File size limit**: 10 MB
   - **Allowed MIME types**: PDF, DOCX, XLSX, PPTX, DOC, XLS, PPT, TXT

If the bucket wasn't created automatically, create it manually:
1. Click **"New bucket"**
2. Name: `documents`
3. Public: **No**
4. File size limit: `10485760` (10MB)
5. Allowed MIME types: Add all document types listed above

### Install Required NPM Packages

For text extraction from uploaded documents:

```bash
cd note-ai-app

# Install text extraction libraries
npm install pdf-parse mammoth xlsx pptxgenjs
npm install --save-dev @types/pdf-parse
```

**Package purposes**:
- `pdf-parse` - Extract text from PDF files
- `mammoth` - Extract text from Word documents (.docx)
- `xlsx` - Extract text from Excel spreadsheets (.xlsx)
- `pptxgenjs` - Work with PowerPoint files (.pptx)

### Verify Migration Success

Run these queries in **SQL Editor** to verify:

```sql
-- Check new columns exist
SELECT column_name, data_type
FROM information_schema.columns
WHERE table_name = 'notes'
AND column_name IN ('type', 'file_type', 'file_url', 'original_filename');

-- Check storage bucket exists
SELECT id, name, public, file_size_limit
FROM storage.buckets
WHERE id = 'documents';

-- Check storage policies exist
SELECT policyname
FROM pg_policies
WHERE tablename = 'objects'
AND schemaname = 'storage'
AND policyname LIKE '%documents%';
```

Expected results:
- 5 new columns in `notes` table
- 1 storage bucket named `documents`
- 4 storage policies (insert, select, update, delete)

### Troubleshooting

**Issue**: Storage bucket not created

**Solution**: Create it manually via Dashboard (see "Set Up Supabase Storage Bucket" above)

---

**Issue**: Storage policies failing

**Solution**: Run these manually in SQL Editor:

```sql
-- Allow uploads
CREATE POLICY "Allow public uploads to documents bucket"
ON storage.objects FOR INSERT
WITH CHECK (bucket_id = 'documents');

-- Allow reads
CREATE POLICY "Allow public reads from documents bucket"
ON storage.objects FOR SELECT
USING (bucket_id = 'documents');

-- Allow updates
CREATE POLICY "Allow public updates to documents bucket"
ON storage.objects FOR UPDATE
USING (bucket_id = 'documents');

-- Allow deletes
CREATE POLICY "Allow public deletes from documents bucket"
ON storage.objects FOR DELETE
USING (bucket_id = 'documents');
```

---

**Issue**: File upload fails with "File size too large"

**Solution**: Increase bucket size limit in Supabase Dashboard → Storage → documents bucket → Settings

---

## Next Steps

Once setup is complete:

1. ✅ Database is ready
2. ✅ Environment configured
3. ✅ Dependencies installed

**Now proceed to**:
- Building the API routes (see `/docs/API.md`)
- Creating UI components
- Implementing RAG pipeline

---

## Useful Commands

```bash
# Start development server
npm run dev

# Build for production
npm run build

# Start production server
npm start

# Run TypeScript type checking
npm run type-check

# Lint code
npm run lint
```

---

## Resources

- **Supabase Docs**: https://supabase.com/docs
- **pgvector Guide**: https://github.com/pgvector/pgvector
- **OpenAI API Docs**: https://platform.openai.com/docs
- **Next.js 14 Docs**: https://nextjs.org/docs

---

*Last updated: 2025-10-27*
