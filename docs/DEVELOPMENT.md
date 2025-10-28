# Development Guide

Guide for developers working on or extending this project.

---

## Project Structure

```
note-ai-app/
├── app/
│   ├── api/                    # API routes (Next.js App Router)
│   │   ├── notes/             # Notes CRUD
│   │   │   ├── route.ts       # GET /notes, POST /notes
│   │   │   └── [id]/
│   │   │       └── route.ts   # GET/PUT/DELETE /notes/[id]
│   │   ├── embeddings/
│   │   │   └── generate/
│   │   │       └── route.ts   # POST /embeddings/generate
│   │   └── chat/
│   │       └── route.ts       # POST /chat (RAG pipeline)
│   ├── layout.tsx             # Root layout
│   └── page.tsx               # Main app page (3-panel layout)
│
├── components/
│   ├── NotesList.tsx          # Sidebar notes list
│   ├── MarkdownEditor.tsx     # Center editor panel
│   └── AIChat.tsx             # Right chat panel
│
├── lib/
│   ├── supabase.ts            # Supabase client & types
│   ├── openai.ts              # OpenAI client & helpers
│   └── chunking.ts            # Text chunking utilities
│
├── docs/
│   ├── ARCHITECTURE.md        # System design & data flow
│   ├── SETUP.md               # Setup instructions
│   ├── API.md                 # API documentation
│   ├── DEVELOPMENT.md         # This file
│   └── vector-search-function.sql
│
├── .env.local.example         # Environment template
├── package.json
└── tsconfig.json
```

---

## Code Organization Patterns

### API Routes (Next.js 14 App Router)

**Location**: `app/api/[resource]/route.ts`

**Pattern**:
```typescript
import { NextRequest, NextResponse } from 'next/server'

export async function GET(request: NextRequest) {
  try {
    // 1. Validate request
    // 2. Query database
    // 3. Return response
    return NextResponse.json({ data })
  } catch (error) {
    // 4. Handle errors
    return NextResponse.json({ error: 'Message' }, { status: 500 })
  }
}
```

**Best practices**:
- Always wrap in try-catch
- Validate input early
- Return consistent error format
- Use appropriate HTTP status codes
- Add JSDoc comments

### Components (React Client Components)

**Pattern**:
```typescript
'use client'  // Required for hooks in App Router

import { useState, useEffect } from 'react'

interface ComponentProps {
  // Props with types
}

export default function Component({ ...props }: ComponentProps) {
  // 1. State
  const [data, setData] = useState()

  // 2. Effects
  useEffect(() => {
    // Side effects
  }, [dependencies])

  // 3. Handlers
  const handleAction = () => {
    // Logic
  }

  // 4. Render
  return <div>...</div>
}
```

**Best practices**:
- Mark as `'use client'` when using hooks
- Type all props with interfaces
- Use meaningful variable names
- Extract complex logic to separate functions
- Add loading/error states

### Utilities (Pure Functions)

**Pattern**:
```typescript
/**
 * Function description
 *
 * @param input - Description
 * @returns Description
 *
 * @example
 * const result = utilityFunction('input')
 */
export function utilityFunction(input: string): ReturnType {
  // Implementation
  return result
}
```

**Best practices**:
- Prefer pure functions (no side effects)
- Add JSDoc with examples
- Export named functions (not default)
- Unit testable (future)

---

## RAG Pipeline Deep Dive

### How Embeddings Work

**1. Text → Vector**
```
Input: "Machine learning is awesome"
      ↓ (OpenAI text-embedding-ada-002)
Output: [0.123, -0.456, 0.789, ..., 0.321]  // 1536 numbers
```

**2. Chunking Strategy**

```typescript
// lib/chunking.ts
chunkText(content, 800, 200)
//         ↓       ↓    ↓
//      content  size overlap
```

**Why chunking?**:
- Embeddings have max 8K token limit
- Smaller chunks = more precise retrieval
- Overlap preserves context at boundaries

**Example**:
```
Note: "AI is... [2000 chars] ...the future"

Chunks:
1. [0-800]: "AI is... neural networks"
2. [600-1400]: "neural networks... deep learning"  ← overlap
3. [1200-2000]: "deep learning... the future"
```

### Vector Similarity Search

**Cosine Similarity**:
```
similarity = (A · B) / (||A|| × ||B||)

Where:
A = query embedding [0.1, 0.2, ...]
B = chunk embedding [0.15, 0.18, ...]
Result: 0.87 (0=different, 1=identical)
```

**PostgreSQL with pgvector**:
```sql
SELECT * FROM note_embeddings
ORDER BY embedding <=> '[0.1, 0.2, ...]'::vector
LIMIT 5;
-- <=> is cosine distance operator
-- Lower distance = higher similarity
```

**Why pgvector vs ChromaDB/Pinecone?**:
- No extra service to manage
- Postgres-native (ACID guarantees)
- Joins with notes table
- Lower ops complexity

### Context Assembly

```typescript
// app/api/chat/route.ts - formatContext()

Input:
[
  { note_id: 'A', note_title: 'AI', chunk_text: '...' },
  { note_id: 'A', note_title: 'AI', chunk_text: '...' },
  { note_id: 'B', note_title: 'ML', chunk_text: '...' }
]

Output:
"""
[Note: "AI"]
Chunk 1 text...

Chunk 2 text...

---

[Note: "ML"]
Chunk text...
"""
```

**Sent to GPT-4**:
```typescript
[
  { role: 'system', content: 'You are...' },
  { role: 'user', content: `Context:\n${context}\n\nQuestion: ${message}` }
]
```

---

## Adding New Features

### Example: Add Note Sharing

**1. Database Migration**

```sql
-- Add to SETUP.md or create migration
CREATE TABLE note_shares (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  note_id UUID REFERENCES notes(id) ON DELETE CASCADE,
  share_token TEXT UNIQUE NOT NULL,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_share_token ON note_shares(share_token);
```

**2. API Route**

```typescript
// app/api/notes/[id]/share/route.ts
export async function POST(req: NextRequest, { params }) {
  const { id } = await params

  // Generate unique token
  const token = generateShareToken()

  // Insert share record
  const { data, error } = await supabase
    .from('note_shares')
    .insert({ note_id: id, share_token: token })
    .select()
    .single()

  if (error) return NextResponse.json({ error }, { status: 500 })

  return NextResponse.json({
    shareUrl: `${baseUrl}/share/${token}`
  })
}
```

**3. UI Component**

```typescript
// components/ShareButton.tsx
export default function ShareButton({ noteId }) {
  const [shareUrl, setShareUrl] = useState(null)

  const handleShare = async () => {
    const res = await fetch(`/api/notes/${noteId}/share`, { method: 'POST' })
    const data = await res.json()
    setShareUrl(data.shareUrl)
  }

  return (
    <button onClick={handleShare}>
      Share Note
    </button>
  )
}
```

**4. Documentation**

Update:
- `docs/API.md` - Add new endpoint
- `docs/ARCHITECTURE.md` - Add to database schema
- This file - Add to "Features Added" section

---

## Testing Strategy

### Manual Testing

**Current approach** (MVP):
- Test in browser during development
- Use Postman/cURL for API testing
- Check Supabase dashboard for data

**Recommended for production**:
```typescript
// __tests__/api/notes.test.ts
import { GET, POST } from '@/app/api/notes/route'

describe('Notes API', () => {
  it('should list all notes', async () => {
    const response = await GET()
    const data = await response.json()
    expect(data.notes).toBeDefined()
  })
})
```

**Run tests**:
```bash
npm install --save-dev jest @testing-library/react
npm run test
```

### Integration Testing

**Test RAG pipeline end-to-end**:
1. Create note with known content
2. Generate embeddings
3. Ask question in chat
4. Verify correct note is cited

### Load Testing

**For production**:
```bash
# Install k6
brew install k6

# Test API
k6 run load-test.js
```

---

## Common Development Tasks

### Add New API Endpoint

1. Create route file: `app/api/[name]/route.ts`
2. Export HTTP method functions (GET, POST, etc.)
3. Add types to `lib/supabase.ts` if new table
4. Document in `docs/API.md`

### Add New Component

1. Create file: `components/[Name].tsx`
2. Mark `'use client'` if using hooks
3. Define props interface
4. Add JSDoc comments
5. Import in parent component

### Modify Database Schema

1. Update SQL in `docs/SETUP.md`
2. Run migration in Supabase SQL Editor
3. Update types in `lib/supabase.ts`
4. Update `docs/ARCHITECTURE.md`

### Add Environment Variable

1. Add to `.env.local`
2. Add to `.env.local.example` (without value)
3. Document in `docs/SETUP.md`
4. Reference with `process.env.VAR_NAME`

---

## Performance Optimization

### Current Bottlenecks

1. **Embedding Generation**: 1-2 seconds per note
   - Solution: Background job queue (Bull, BullMQ)
   - Future: Batch process on server

2. **Vector Search**: Gets slower with >10K embeddings
   - Solution: Create IVFFlat index (see SETUP.md)
   - Future: Use HNSW index (better performance)

3. **GPT-4 Latency**: 2-5 seconds per response
   - Solution: Stream responses (future feature)
   - Alternative: Use `gpt-3.5-turbo` (10x faster)

### Optimization Checklist

- [ ] Add database indexes for frequent queries
- [ ] Implement caching (Redis or in-memory)
- [ ] Use React.memo for expensive components
- [ ] Lazy load markdown preview
- [ ] Debounce auto-save (already implemented)
- [ ] Compress API responses (gzip)
- [ ] Use CDN for static assets

---

## Debugging Tips

### Embeddings Not Working

**Check**:
1. OpenAI API key is valid: `echo $OPENAI_API_KEY`
2. Check Supabase table: `SELECT COUNT(*) FROM note_embeddings`
3. View embedding generation logs in terminal
4. Verify pgvector extension: `SELECT * FROM pg_extension WHERE extname = 'vector'`

**Common issues**:
- API key quota exceeded
- Network timeout
- Vector dimension mismatch (should be 1536)

### Chat Not Returning Results

**Check**:
1. Notes have embeddings: `SELECT note_id, COUNT(*) FROM note_embeddings GROUP BY note_id`
2. Vector search is working: Run `vector-search-function.sql`
3. GPT-4 API access (requires upgraded OpenAI account)

**Debug vector search**:
```typescript
// Temporarily add to app/api/chat/route.ts
console.log('Query embedding:', questionEmbedding.slice(0, 5))
console.log('Found chunks:', relevantChunks.length)
console.log('Top chunk similarity:', relevantChunks[0]?.similarity)
```

### Slow Performance

**Profile**:
```typescript
const start = Date.now()
// ... operation
console.log(`Operation took ${Date.now() - start}ms`)
```

**Check**:
- Supabase query performance in dashboard
- OpenAI API response times
- Browser Network tab for slow requests

---

## Security Considerations

### Current (MVP) Security

**Lacks**:
- Authentication (anyone can access)
- Authorization (no user ownership)
- Input sanitization (basic validation only)
- Rate limiting
- CSRF protection

**Risks**:
- Public data exposure
- API abuse
- Injection attacks (SQL, prompt injection)

### Hardening for Production

**Phase 1: Authentication**
```typescript
// Use Supabase Auth
import { createServerClient } from '@supabase/ssr'

export async function GET(request) {
  const supabase = createServerClient(...)
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  // Proceed with authenticated user
}
```

**Phase 2: Row Level Security**
```sql
-- Enable RLS
ALTER TABLE notes ENABLE ROW LEVEL SECURITY;

-- Policy: Users can only see their own notes
CREATE POLICY notes_select_policy ON notes
  FOR SELECT
  USING (auth.uid() = user_id);
```

**Phase 3: Rate Limiting**
```typescript
// Use Vercel Edge Config or Upstash Redis
import { Ratelimit } from '@upstash/ratelimit'

const ratelimit = new Ratelimit({
  redis: ...,
  limiter: Ratelimit.slidingWindow(10, '10 s')
})

export async function POST(request) {
  const { success } = await ratelimit.limit(userId)
  if (!success) {
    return NextResponse.json({ error: 'Rate limit exceeded' }, { status: 429 })
  }
  // ...
}
```

**Phase 4: Input Sanitization**
```typescript
import DOMPurify from 'isomorphic-dompurify'

const sanitized = DOMPurify.sanitize(userInput)
```

---

## Deployment

### Vercel (Recommended)

**1. Push to GitHub**
```bash
git init
git add .
git commit -m "Initial commit"
git remote add origin <your-repo>
git push -u origin main
```

**2. Import to Vercel**
- Go to vercel.com
- Click "New Project"
- Import your GitHub repo
- Add environment variables

**3. Environment Variables**
```
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
OPENAI_API_KEY=...
```

**4. Deploy**
- Automatic on push to main branch
- Preview deployments for PRs

### Alternative: Docker

```dockerfile
# Dockerfile
FROM node:18-alpine

WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY . .
RUN npm run build

EXPOSE 3000
CMD ["npm", "start"]
```

```bash
docker build -t note-ai-app .
docker run -p 3000:3000 --env-file .env.local note-ai-app
```

---

## Future Enhancements

### High Priority

- [ ] **User Authentication** (Supabase Auth)
  - Email/password login
  - Google OAuth
  - User profiles

- [ ] **Note Organization**
  - Folders/nested structure
  - Favorites/pinned notes
  - Archive/trash

- [ ] **Advanced Search**
  - Full-text search (PostgreSQL FTS)
  - Filter by date, tags
  - Search within note

### Medium Priority

- [ ] **Rich Text Editor** (TipTap or Lexical)
  - WYSIWYG editing
  - Image uploads
  - Embedded media

- [ ] **Collaboration**
  - Share notes with users
  - Real-time editing (Supabase Realtime)
  - Comments

- [ ] **Export/Import**
  - Export to PDF
  - Export to Markdown
  - Import from Notion, Evernote

### Low Priority

- [ ] **Mobile App** (React Native)
- [ ] **Browser Extension** (web clipper)
- [ ] **Voice Notes** (transcription with Whisper)
- [ ] **Multi-modal AI** (image understanding)
- [ ] **Notion-style databases** (tables, kanban)

---

## Contributing

### Workflow

1. Fork repository
2. Create feature branch: `git checkout -b feature/name`
3. Make changes with JSDoc comments
4. Update documentation
5. Test locally
6. Commit: `git commit -m "Add feature: description"`
7. Push: `git push origin feature/name`
8. Create Pull Request

### Code Style

- Use TypeScript strict mode
- Follow existing patterns
- Add JSDoc to all functions
- Use meaningful variable names
- Keep functions small (<50 lines)

### Commit Messages

Format: `<type>: <description>`

Types:
- `feat`: New feature
- `fix`: Bug fix
- `docs`: Documentation
- `style`: Formatting
- `refactor`: Code restructure
- `test`: Add tests
- `chore`: Tooling, deps

Examples:
- `feat: add note sharing functionality`
- `fix: resolve embedding generation timeout`
- `docs: update API documentation`

---

## Resources

### Documentation
- [Next.js 14 Docs](https://nextjs.org/docs)
- [Supabase Docs](https://supabase.com/docs)
- [pgvector Guide](https://github.com/pgvector/pgvector)
- [OpenAI API Docs](https://platform.openai.com/docs)

### Learning
- [RAG Explained](https://www.pinecone.io/learn/retrieval-augmented-generation/)
- [Vector Databases](https://www.pinecone.io/learn/vector-database/)
- [Prompt Engineering](https://platform.openai.com/docs/guides/prompt-engineering)

### Tools
- [Supabase Studio](https://supabase.com/docs/guides/platform/studio) - Database GUI
- [Postman](https://www.postman.com/) - API testing
- [pgAdmin](https://www.pgadmin.org/) - PostgreSQL GUI

---

*Last updated: 2025-10-27*
