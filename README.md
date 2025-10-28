# Note AI App

A modern note-taking app that combines Notion's markdown editor with NotebookLM's AI chat capabilities. Write notes, ask questions, and get AI-powered answers with source citations.

---

## Features

### Markdown Note Editor
- Clean, distraction-free writing
- Edit and preview modes
- Auto-save (no manual saving needed)
- Tag organization
- Full markdown support with code highlighting

### Document Upload & Text Extraction
- **Upload documents**: PDF, Word (.docx), Excel (.xlsx), PowerPoint (.pptx), and text files
- **Automatic text extraction**: Extracts readable text from uploaded files
- **Searchable content**: AI can search across both notes and documents
- **File management**: Download original files anytime
- **Smart icons**: Visual indicators for different file types (📄 PDF, 📝 Word, 📊 Excel, 📽️ PowerPoint)

### AI Chat Assistant
- Ask questions about your notes **and documents**
- Semantic search using vector embeddings
- GPT-4 powered responses
- Source citations with clickable links (works for both notes and documents)
- Conversation history

### Smart Search (RAG)
- Automatically chunks and embeds your notes and documents
- Vector similarity search finds relevant content
- Works across all your notes and documents simultaneously
- No manual indexing required

---

## Quick Start

### Prerequisites

- Node.js 18+
- Supabase account ([Sign up free](https://supabase.com))
- OpenAI API key ([Get one here](https://platform.openai.com/api-keys))

### Installation

**1. Install dependencies**
```bash
npm install
```

**2. Set up Supabase**
- Create a new Supabase project
- Enable the `vector` extension (Database → Extensions)
- Run the SQL migrations from `docs/SETUP.md` (includes document upload support)
- Run the `search_similar_chunks` function from `docs/vector-search-function.sql`
- Copy your project URL and anon key

**3. Get OpenAI API key**
- Go to [platform.openai.com/api-keys](https://platform.openai.com/api-keys)
- Create a new key
- Set a billing limit to avoid surprises

**4. Configure environment**
```bash
cp .env.local.example .env.local
# Edit .env.local with your keys:
# - NEXT_PUBLIC_SUPABASE_URL
# - NEXT_PUBLIC_SUPABASE_ANON_KEY
# - OPENAI_API_KEY
```

**5. Run the app**
```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000)

---

## How It Works

### The 3-Panel Interface

```
┌─────────────────────────────────────────────────┐
│  [Notes List]  │   [Editor]     │  [AI Chat]   │
│                │                │              │
│  • Note 1      │  # My Note     │  💬 Ask me   │
│  • Note 2      │                │    anything! │
│  + New Note    │  Content here  │              │
│                │                │  [Send]      │
└─────────────────────────────────────────────────┘
```

1. **Left**: Browse notes, upload documents
2. **Center**: Write in markdown or view uploaded documents
3. **Right**: Chat with AI about your notes and documents

### Under the Hood

**When you create a note:**
1. Note is saved to Supabase database
2. Content is split into chunks (~800 characters each)
3. Each chunk is converted to a vector embedding via OpenAI
4. Embeddings are stored for semantic search

**When you upload a document:**
1. File is validated (type and size checks)
2. Text is extracted based on file type (PDF, Word, Excel, etc.)
3. Original file is stored in Supabase Storage
4. Extracted text is chunked and embedded (same as notes)
5. Document appears in sidebar with file type icon

**When you ask a question:**
1. Your question is converted to a vector
2. Similar chunks are found using vector search (searches both notes AND documents)
3. Relevant chunks are sent to GPT-4 with your question
4. AI responds with citations to source notes/documents
5. Click citations to view the note or document

This is called **RAG (Retrieval-Augmented Generation)** - the AI answers based on your actual notes, not general knowledge.

---

## Usage Examples

### Taking Notes

1. Click "+ New Note" in sidebar
2. Give it a title
3. Write in markdown (supports headers, lists, code blocks, etc.)
4. Add tags by typing in the tag field
5. Toggle "Preview" to see rendered markdown
6. Everything auto-saves

### Uploading Documents

1. Click "📎 Upload File" in sidebar
2. Select a document (PDF, Word, Excel, PowerPoint, or text file)
3. File is processed automatically:
   - Text extracted from the document
   - Original file stored in cloud
   - Made searchable by AI
4. Document appears in sidebar with icon (📄 for PDF, 📝 for Word, etc.)
5. Click to view extracted text
6. Download original file anytime with "⬇ Download Original" button

**Supported formats:**
- PDF (`.pdf`)
- Word (`.docx`, `.doc`)
- Excel (`.xlsx`, `.xls`)
- PowerPoint (`.pptx`, `.ppt`)
- Text (`.txt`)

**Limits:**
- Maximum file size: 10 MB
- Text extraction may be partial for scanned PDFs

### Asking Questions

**Simple queries:**
> "What did I write about machine learning?"

**Summaries:**
> "Summarize my notes on project planning"

**Connections:**
> "How do my ideas about AI relate to my work notes?"

**Follow-ups:**
> "Tell me more about that"
> (Remembers conversation context)

### Best Practices

- **Be specific**: "What are my thoughts on GPT-4?" is better than "AI stuff?"
- **Create detailed notes**: More content = better AI responses
- **Use tags**: Helps you organize and filter notes
- **Review sources**: Click citations to verify AI answers

---

## Tech Stack

| Technology | Purpose |
|------------|---------|
| **Next.js 14** | React framework (App Router) |
| **TypeScript** | Type safety |
| **Tailwind CSS** | Styling |
| **Supabase** | PostgreSQL database + pgvector |
| **OpenAI** | GPT-4 (chat) + text-embedding-ada-002 |
| **React Markdown** | Markdown rendering |

---

## Project Structure

```
note-ai-app/
├── app/
│   ├── api/              # API routes
│   │   ├── notes/       # Notes CRUD
│   │   ├── embeddings/  # Vector embeddings
│   │   └── chat/        # AI chat
│   └── page.tsx         # Main app
├── components/
│   ├── NotesList.tsx
│   ├── MarkdownEditor.tsx
│   └── AIChat.tsx
├── lib/
│   ├── supabase.ts      # Database client
│   ├── openai.ts        # AI client
│   └── chunking.ts      # Text processing
└── docs/                # Documentation
    ├── ARCHITECTURE.md  # System design
    ├── SETUP.md         # Setup guide
    ├── API.md           # API reference
    └── DEVELOPMENT.md   # Dev guide
```

---

## Documentation

Comprehensive guides are in the `/docs` folder:

- **[SETUP.md](docs/SETUP.md)** - Detailed setup instructions and troubleshooting
- **[ARCHITECTURE.md](docs/ARCHITECTURE.md)** - How the system works (data flow, RAG pipeline)
- **[API.md](docs/API.md)** - Complete API reference with examples
- **[DEVELOPMENT.md](docs/DEVELOPMENT.md)** - For developers extending the app

---

## Common Issues

### "Invalid API key" error
- Check `.env.local` has `OPENAI_API_KEY=sk-...`
- Restart dev server after changing env vars
- Verify key is valid at platform.openai.com

### AI returns "I couldn't find relevant information"
- Make sure notes have embeddings (check Supabase `note_embeddings` table)
- Wait a few seconds after creating a note (embedding generation is async)
- Try asking a different way

### Notes aren't saving
- Check Supabase connection (URL and anon key in `.env.local`)
- Look for errors in browser console
- Verify `notes` table exists in Supabase

### Slow performance
- Embedding generation takes 1-2 seconds per note (normal)
- AI responses take 2-5 seconds (GPT-4 is slower but higher quality)
- First query after starting app may be slower

See [SETUP.md](docs/SETUP.md#common-issues--troubleshooting) for more help.

---

## Costs

### Development (Free Tier)
- **Supabase**: Free (500 MB database, 50K API requests/month)
- **OpenAI**: ~$0.10-0.50/month for light usage

### Production (Estimated)
- **Supabase Pro**: $25/month (8 GB database, 5M API requests)
- **OpenAI**: ~$1-5 per 100 notes + ~$0.01-0.03 per chat message
- **Vercel**: Free (or $20/month for Pro features)

**Example**: 100 notes + 500 chat messages/month ≈ $25-30 total

---

## Roadmap

### v1.0 (Current - MVP)
- [x] Note CRUD
- [x] Markdown editing
- [x] AI chat with RAG
- [x] Source citations
- [x] Tag organization

### v1.1 (Next)
- [ ] User authentication (Supabase Auth)
- [ ] Note sharing (public links)
- [ ] Search notes by title/tags
- [ ] Dark mode

### v2.0 (Future)
- [ ] Rich text editor (WYSIWYG)
- [ ] File/image uploads
- [ ] Folders and nested organization
- [ ] Real-time collaboration
- [ ] Mobile app

See [DEVELOPMENT.md](docs/DEVELOPMENT.md#future-enhancements) for full roadmap.

---

## Contributing

Contributions welcome! Please:

1. Read [DEVELOPMENT.md](docs/DEVELOPMENT.md) for code patterns
2. Fork the repo
3. Create a feature branch
4. Add tests (if applicable)
5. Update documentation
6. Submit a PR

---

## License

MIT License - feel free to use this project for learning or as a foundation for your own apps.

---

## Acknowledgments

Built with:
- [Next.js](https://nextjs.org/)
- [Supabase](https://supabase.com/)
- [OpenAI](https://openai.com/)
- [pgvector](https://github.com/pgvector/pgvector)
- [Tailwind CSS](https://tailwindcss.com/)



*Last updated: 2025-10-27*
