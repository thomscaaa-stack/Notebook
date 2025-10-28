# Architecture Documentation

## System Overview

This is a note-taking application that combines a Notion-like markdown editor with NotebookLM-style AI chat capabilities. The app allows users to create and manage notes while having an AI assistant that can search through all notes and answer questions with source citations.

### Core Capabilities

1. **Note Management**: Create, read, update, and delete markdown notes
2. **Markdown Editing**: Rich text editing with live preview
3. **AI Chat**: Conversational interface powered by GPT-4
4. **Semantic Search**: Vector similarity search to find relevant note content
5. **Source Citations**: Clickable references to notes used in AI responses

---

## Data Flow Architecture

```
User Creates/Edits Note
    ↓
Save to Supabase (notes table)
    ↓
Trigger Background Embedding Job
    ↓
1. Chunk note content (500-1000 chars)
2. Generate embeddings via OpenAI API
3. Store in note_embeddings table
    ↓
Ready for AI Search

User Asks Question in Chat
    ↓
1. Generate question embedding
2. Vector similarity search (pgvector cosine)
3. Retrieve top K relevant chunks
    ↓
Send to GPT-4:
  - System prompt
  - Retrieved context chunks
  - User question
  - Conversation history
    ↓
GPT-4 generates response with citations
    ↓
Display with clickable source links
```

---

## RAG (Retrieval-Augmented Generation) Pipeline

### Phase 1: Embedding & Storage

**When**: After note creation or update

**Process**:
1. **Chunking**: Split note content into overlapping chunks
   - Chunk size: 500-1000 characters
   - Overlap: 100-200 characters (to preserve context at boundaries)
   - Preserve sentence boundaries (don't split mid-sentence)

2. **Embedding Generation**:
   - Use OpenAI `text-embedding-ada-002` (1536 dimensions)
   - Generate one embedding per chunk
   - Cost: ~$0.0001 per 1K tokens

3. **Storage**:
   - Store chunks in `note_embeddings` table
   - Each chunk linked to parent note via `note_id`
   - Include `chunk_index` to maintain order

**Why Async**: Embedding generation can take 1-2 seconds per note. Running async ensures UI stays responsive.

### Phase 2: Retrieval

**When**: User asks a question in chat

**Process**:
1. **Query Embedding**: Generate embedding for user's question
2. **Vector Search**: Use pgvector's `<=>` operator for cosine similarity
   ```sql
   SELECT * FROM note_embeddings
   ORDER BY embedding <=> $1
   LIMIT 5
   ```
3. **Ranking**: Top K chunks (K=5 default) by similarity score
4. **Context Assembly**: Combine chunks with note metadata

### Phase 3: Generation

**When**: After retrieval completes

**Process**:
1. **Context Preparation**:
   - Format retrieved chunks with note titles
   - Include chunk text and note metadata
   - Deduplicate if multiple chunks from same note

2. **Prompt Construction**:
   ```
   System: You are a helpful assistant with access to user's notes.
           Answer based on provided context. Cite sources.

   Context: [Retrieved chunks with note titles]

   Conversation History: [Previous Q&A]

   User Question: [Current question]
   ```

3. **GPT-4 Call**:
   - Model: `gpt-4-turbo-preview` or `gpt-4`
   - Temperature: 0.7 (balance creativity/accuracy)
   - Max tokens: 1000
   - Response includes citations like [Note: "Title"]

4. **Citation Parsing**:
   - Extract note references from response
   - Convert to clickable UI elements
   - Map to note IDs for navigation

---

## Database Schema

### Tables

#### `notes`
Primary table for storing user notes.

```sql
CREATE TABLE notes (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  title TEXT NOT NULL,
  content TEXT NOT NULL DEFAULT '',
  tags TEXT[] DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Index for faster queries
CREATE INDEX idx_notes_created_at ON notes(created_at DESC);
CREATE INDEX idx_notes_tags ON notes USING GIN(tags);
```

**Fields**:
- `id`: UUID, primary key
- `title`: Note title (required)
- `content`: Markdown content
- `tags`: Array of tag strings for basic organization
- `created_at`: Auto-set timestamp
- `updated_at`: Updated on every edit

#### `note_embeddings`
Stores vector embeddings for semantic search.

```sql
-- Enable pgvector extension
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE note_embeddings (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  note_id UUID NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
  chunk_text TEXT NOT NULL,
  chunk_index INTEGER NOT NULL,
  embedding vector(1536) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Critical index for vector similarity search
CREATE INDEX idx_embeddings_vector ON note_embeddings
USING ivfflat (embedding vector_cosine_ops)
WITH (lists = 100);

-- Index for fetching all chunks of a note
CREATE INDEX idx_embeddings_note_id ON note_embeddings(note_id);
```

**Fields**:
- `id`: UUID, primary key
- `note_id`: Foreign key to notes table (CASCADE delete)
- `chunk_text`: The actual text chunk (for context display)
- `chunk_index`: Position in original note (0-indexed)
- `embedding`: Vector(1536) - OpenAI embedding
- `created_at`: When embedding was created

**Relationships**:
- One note → Many embeddings (1:N)
- Delete note → Cascade delete all embeddings

### pgvector Configuration

**Why pgvector?**
- Built into Supabase (no separate service)
- Postgres-native (ACID guarantees)
- Excellent performance with proper indexing
- Lower ops overhead vs ChromaDB/Pinecone

**Index Type**: IVFFlat (Inverted File with Flat compression)
- Lists parameter: 100 (good for 10K-100K vectors)
- Distance metric: Cosine similarity (`vector_cosine_ops`)
- Trade-off: ~98% recall, 10-100x faster than exact search

---

## API Endpoints

All endpoints are Next.js 14 App Router route handlers.

### Notes API

#### `POST /api/notes`
Create a new note.

**Request**:
```json
{
  "title": "My Note",
  "content": "Note content in markdown",
  "tags": ["work", "ideas"]
}
```

**Response**:
```json
{
  "id": "uuid",
  "title": "My Note",
  "content": "...",
  "tags": ["work", "ideas"],
  "created_at": "2025-01-15T...",
  "updated_at": "2025-01-15T..."
}
```

**Side Effect**: Triggers async embedding generation

---

#### `GET /api/notes`
List all notes (sorted by most recent).

**Response**:
```json
{
  "notes": [
    { "id": "...", "title": "...", "created_at": "..." },
    ...
  ]
}
```

---

#### `GET /api/notes/[id]`
Get single note by ID.

**Response**:
```json
{
  "id": "uuid",
  "title": "...",
  "content": "...",
  "tags": [...],
  "created_at": "...",
  "updated_at": "..."
}
```

---

#### `PUT /api/notes/[id]`
Update existing note.

**Request**:
```json
{
  "title": "Updated Title",
  "content": "Updated content",
  "tags": ["new", "tags"]
}
```

**Response**: Updated note object

**Side Effect**:
- Delete old embeddings
- Generate new embeddings

---

#### `DELETE /api/notes/[id]`
Delete a note.

**Response**:
```json
{ "success": true }
```

**Side Effect**: Cascade deletes embeddings

---

### AI Chat API

#### `POST /api/chat`
Send a message to AI and get response with sources.

**Request**:
```json
{
  "message": "What did I write about machine learning?",
  "conversationHistory": [
    { "role": "user", "content": "..." },
    { "role": "assistant", "content": "..." }
  ]
}
```

**Process**:
1. Generate embedding for message
2. Vector search for top 5 relevant chunks
3. Format context with note titles
4. Call GPT-4 with context + history
5. Parse citations from response

**Response**:
```json
{
  "response": "Based on your notes, you wrote about... [Note: \"ML Basics\"]",
  "sources": [
    {
      "noteId": "uuid",
      "noteTitle": "ML Basics",
      "snippet": "Relevant chunk text..."
    }
  ]
}
```

---

### Embeddings API (Internal)

#### `POST /api/embeddings/generate`
Generate embeddings for a note (called internally).

**Request**:
```json
{
  "noteId": "uuid",
  "content": "Note content to embed"
}
```

**Process**:
1. Delete existing embeddings for note
2. Chunk content
3. Generate embeddings via OpenAI
4. Store in database

**Response**:
```json
{
  "success": true,
  "chunksCreated": 5
}
```

---

## Technology Stack

### Frontend Framework
**Next.js 14 (App Router)**

**Why?**
- Server components reduce client bundle
- Built-in API routes (no separate backend)
- TypeScript support out of the box
- Great DX with hot reload
- Vercel deployment ready

**Alternatives considered**:
- Vite + React: More config needed, no API routes
- Remix: Less ecosystem maturity
- Pure SPA: Worse SEO, more complex state management

---

### Database
**Supabase (PostgreSQL + pgvector)**

**Why?**
- Postgres is battle-tested
- pgvector extension built-in (no separate vector DB)
- Real-time subscriptions (future feature)
- Row-level security (future auth)
- Free tier generous for MVP

**Alternatives considered**:
- ChromaDB: Another service to manage
- Pinecone: Expensive, overkill for MVP
- MongoDB Atlas: Less mature vector search

---

### AI Services
**OpenAI (GPT-4 + Embeddings)**

**Why?**
- Best-in-class LLM quality
- `text-embedding-ada-002` is cost-effective
- Simple API, extensive docs
- Function calling for future features

**Cost estimates**:
- Embeddings: ~$0.0001 per 1K tokens (~$0.01 per 100 notes)
- GPT-4: ~$0.03 per 1K tokens (~$0.10 per 50 conversations)

**Alternatives considered**:
- Anthropic Claude: Great but more expensive
- Open-source models: Require hosting, lower quality
- Google PaLM: Less ecosystem support

---

### UI Libraries
**React + Tailwind CSS**

**Why?**
- Tailwind: Utility-first, fast prototyping
- No component library: Keep bundle small
- Markdown: `react-markdown` for rendering
- Code editor: `@uiw/react-textarea-code-editor` (lightweight)

---

## Component Architecture

### Layout Structure

```
┌─────────────────────────────────────────────────┐
│              App Shell (layout.tsx)             │
│  ┌───────────┬────────────────┬──────────────┐  │
│  │  Sidebar  │     Editor     │   AI Chat    │  │
│  │           │                │              │  │
│  │  - Notes  │  - Title       │  - Messages  │  │
│  │    List   │  - Content     │  - Input     │  │
│  │  - Search │  - Edit/View   │  - Sources   │  │
│  │  - New    │  - Tags        │              │  │
│  │           │                │              │  │
│  └───────────┴────────────────┴──────────────┘  │
└─────────────────────────────────────────────────┘
```

### Key Components

**`NotesList`** (`/components/NotesList.tsx`)
- Fetches notes from `/api/notes`
- Displays as sorted list
- Handles note selection
- "New Note" button

**`MarkdownEditor`** (`/components/MarkdownEditor.tsx`)
- Textarea for editing
- Toggle between edit/preview modes
- Auto-save on blur (debounced)
- Syntax highlighting for code blocks

**`AIChat`** (`/components/AIChat.tsx`)
- Message list with auto-scroll
- Input field with submit
- Displays sources as clickable chips
- Conversation history management

**`SourceCitation`** (`/components/SourceCitation.tsx`)
- Clickable note reference
- Shows snippet on hover
- Navigates to note on click

---

## State Management

**Approach**: React hooks + URL state (no Redux/Zustand needed)

**State locations**:
- **Selected note ID**: URL param (`/note/[id]`)
- **Notes list**: useState + SWR for caching
- **Chat messages**: useState (ephemeral, no persistence MVP)
- **Editor content**: Controlled input + auto-save

**Data fetching**:
- Use native `fetch` with Next.js caching
- Optimistic updates for better UX
- Error boundaries for graceful failures

---

## Error Handling Strategy

### API Errors
- Network failures: Retry with exponential backoff
- 400s: Show user-friendly message
- 500s: Log to console, show generic error
- Rate limits: Queue requests, show warning

### Embedding Generation
- Failure: Log error, allow note save anyway
- Retry: Background job with 3 attempts
- Fallback: Note still searchable by title/tags

### Chat Errors
- OpenAI timeout: Show "Taking longer than expected"
- No results: "I couldn't find relevant notes"
- API key invalid: Dev-only error message

---

## Performance Considerations

### Embedding Generation
- **Async processing**: Non-blocking, uses API route
- **Chunking strategy**: Balance accuracy vs cost
- **Batch processing**: Future optimization for bulk imports

### Vector Search
- **Index tuning**: IVFFlat with lists=100
- **Limit results**: Top 5 chunks (configurable)
- **Caching**: Could cache common queries (future)

### UI Responsiveness
- **Debounced auto-save**: 500ms delay
- **Optimistic updates**: Show changes immediately
- **Lazy loading**: Load note content on demand

---

## Security Considerations (MVP)

**Current**:
- Anonymous access via Supabase anon key
- Client-side OpenAI calls (API route proxy)
- No authentication

**Future**:
- Supabase Auth (email/Google)
- Row-level security (RLS) policies
- API rate limiting per user
- Secrets in environment variables only

---

## Future Enhancements

**Phase 2**:
- User authentication
- Note sharing/collaboration
- Rich text editor (TipTap/Lexical)
- File/image uploads

**Phase 3**:
- Folders/nested organization
- Advanced filters/search
- Export to PDF/Markdown
- Mobile app (React Native)

**Phase 4**:
- Real-time collaboration
- Voice notes with transcription
- Multi-modal AI (image understanding)
- Browser extension for web clipping

---

## Development Workflow

1. **Plan**: This architecture doc
2. **Database**: Set up Supabase + run migrations
3. **API**: Build endpoints, document in API.md
4. **UI**: Component by component
5. **Integration**: Connect all pieces
6. **Polish**: Error handling, loading states
7. **Document**: Update docs as you build

---

## Deployment

**Target**: Vercel (seamless Next.js integration)

**Environment**:
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `OPENAI_API_KEY` (server-side only)

**Build**:
```bash
npm run build
npm run start
```

**Monitoring**:
- Vercel Analytics (built-in)
- Error tracking: Console logs (upgrade to Sentry later)
- Supabase dashboard for DB metrics

---

*Last updated: 2025-10-27*
