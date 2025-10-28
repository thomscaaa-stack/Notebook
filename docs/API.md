## API Documentation

Complete reference for all API endpoints in the note-taking app.

---

## Base URL

```
Development: http://localhost:3000/api
Production: https://your-domain.com/api
```

---

## Notes API

### List All Notes

**Endpoint**: `GET /api/notes`

**Description**: Retrieves all notes sorted by creation date (most recent first). Returns metadata only, not full content.

**Request**: No body required

**Response** (200 OK):
```json
{
  "notes": [
    {
      "id": "123e4567-e89b-12d3-a456-426614174000",
      "title": "My First Note",
      "tags": ["work", "ideas"],
      "created_at": "2025-01-15T10:30:00.000Z",
      "updated_at": "2025-01-15T14:20:00.000Z"
    },
    {
      "id": "234e5678-e89b-12d3-a456-426614174001",
      "title": "Another Note",
      "tags": [],
      "created_at": "2025-01-14T09:00:00.000Z",
      "updated_at": "2025-01-14T09:00:00.000Z"
    }
  ]
}
```

**Example**:
```javascript
fetch('/api/notes')
  .then(res => res.json())
  .then(data => console.log(data.notes))
```

---

### Create Note

**Endpoint**: `POST /api/notes`

**Description**: Creates a new note. Triggers async embedding generation if content is provided.

**Request Body**:
```json
{
  "title": "My Note",
  "content": "Note content in markdown...",
  "tags": ["work", "project"]
}
```

**Fields**:
- `title` (required): String, min 1 character
- `content` (optional): String, default empty
- `tags` (optional): Array of strings, default []

**Response** (201 Created):
```json
{
  "id": "123e4567-e89b-12d3-a456-426614174000",
  "title": "My Note",
  "content": "Note content in markdown...",
  "tags": ["work", "project"],
  "created_at": "2025-01-15T10:30:00.000Z",
  "updated_at": "2025-01-15T10:30:00.000Z"
}
```

**Errors**:
- `400`: Missing or invalid title
- `500`: Database error

**Side Effects**:
- Triggers `/api/embeddings/generate` (async, non-blocking)
- May take 1-2 seconds to generate embeddings

**Example**:
```javascript
fetch('/api/notes', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    title: 'Meeting Notes',
    content: '# Q1 Planning\n\nDiscussed roadmap...',
    tags: ['meetings']
  })
})
```

---

### Get Single Note

**Endpoint**: `GET /api/notes/[id]`

**Description**: Retrieves a single note by ID with full content.

**Path Parameters**:
- `id`: Note UUID

**Response** (200 OK):
```json
{
  "id": "123e4567-e89b-12d3-a456-426614174000",
  "title": "My Note",
  "content": "Full note content here...",
  "tags": ["work"],
  "created_at": "2025-01-15T10:30:00.000Z",
  "updated_at": "2025-01-15T14:20:00.000Z"
}
```

**Errors**:
- `404`: Note not found
- `500`: Database error

**Example**:
```javascript
fetch('/api/notes/123e4567-e89b-12d3-a456-426614174000')
  .then(res => res.json())
  .then(note => console.log(note))
```

---

### Update Note

**Endpoint**: `PUT /api/notes/[id]`

**Description**: Updates an existing note. Regenerates embeddings if content changes.

**Path Parameters**:
- `id`: Note UUID

**Request Body** (at least one field required):
```json
{
  "title": "Updated Title",
  "content": "Updated content...",
  "tags": ["new", "tags"]
}
```

**Fields** (all optional, but at least one required):
- `title`: String
- `content`: String
- `tags`: Array of strings

**Response** (200 OK):
```json
{
  "id": "123e4567-e89b-12d3-a456-426614174000",
  "title": "Updated Title",
  "content": "Updated content...",
  "tags": ["new", "tags"],
  "created_at": "2025-01-15T10:30:00.000Z",
  "updated_at": "2025-01-15T15:00:00.000Z"
}
```

**Errors**:
- `400`: No fields provided or invalid data
- `404`: Note not found
- `500`: Database error

**Side Effects**:
- If content changed:
  - Deletes old embeddings
  - Triggers new embedding generation (async)
- Updates `updated_at` timestamp (automatic trigger)

**Example**:
```javascript
fetch('/api/notes/123e4567-e89b-12d3-a456-426614174000', {
  method: 'PUT',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    content: 'Updated content with new information...'
  })
})
```

---

### Delete Note

**Endpoint**: `DELETE /api/notes/[id]`

**Description**: Deletes a note and all associated embeddings (cascade delete).

**Path Parameters**:
- `id`: Note UUID

**Response** (200 OK):
```json
{
  "success": true
}
```

**Errors**:
- `500`: Database error

**Side Effects**:
- Cascade deletes all embeddings for this note
- Cannot be undone

**Example**:
```javascript
fetch('/api/notes/123e4567-e89b-12d3-a456-426614174000', {
  method: 'DELETE'
})
  .then(res => res.json())
  .then(data => console.log(data.success))
```

---

## Embeddings API

### Generate Embeddings

**Endpoint**: `POST /api/embeddings/generate`

**Description**: Generates vector embeddings for a note's content. Internal API, typically called automatically.

**Request Body**:
```json
{
  "noteId": "123e4567-e89b-12d3-a456-426614174000",
  "content": "Note content to embed..."
}
```

**Fields**:
- `noteId` (required): UUID of the note
- `content` (required): Text content to embed

**Process**:
1. Validates note exists
2. Deletes existing embeddings for this note
3. Chunks content (~800 chars with 200 char overlap)
4. Generates embeddings via OpenAI (batch request)
5. Stores in `note_embeddings` table

**Response** (200 OK):
```json
{
  "success": true,
  "chunksCreated": 5,
  "stats": {
    "totalChunks": 5,
    "avgChunkSize": 750,
    "totalTokens": 950,
    "estimatedCost": "$0.0001"
  }
}
```

**Errors**:
- `400`: Missing or invalid noteId/content
- `404`: Note not found
- `500`: OpenAI API error or database error

**Performance Notes**:
- Time: ~1-3 seconds depending on content length
- Cost: ~$0.0001 per 1K tokens
- Runs async from note creation/update

**Example**:
```javascript
// Usually called internally, but can be triggered manually
fetch('/api/embeddings/generate', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    noteId: '123e4567-e89b-12d3-a456-426614174000',
    content: 'Long note content...'
  })
})
```

---

## Chat API

### Send Chat Message

**Endpoint**: `POST /api/chat`

**Description**: Sends a message to AI and receives response with source citations. Implements RAG (Retrieval-Augmented Generation).

**Request Body**:
```json
{
  "message": "What did I write about machine learning?",
  "conversationHistory": [
    { "role": "user", "content": "Previous question" },
    { "role": "assistant", "content": "Previous answer" }
  ],
  "topK": 5
}
```

**Fields**:
- `message` (required): String, user's question
- `conversationHistory` (optional): Array of previous messages, default []
- `topK` (optional): Number of chunks to retrieve, default 5

**Process**:
1. Generate embedding for user's question
2. Vector similarity search in `note_embeddings`
3. Retrieve top K relevant chunks
4. Format context with note titles
5. Send to GPT-4 with context + history
6. Parse response and extract citations
7. Return response with sources

**Response** (200 OK):
```json
{
  "response": "Based on your notes on ML, you wrote about... [Note: \"ML Basics\"]",
  "sources": [
    {
      "noteId": "123e4567-e89b-12d3-a456-426614174000",
      "noteTitle": "ML Basics",
      "snippet": "Machine learning is a subset of AI that...",
      "similarity": 0.87
    },
    {
      "noteId": "234e5678-e89b-12d3-a456-426614174001",
      "noteTitle": "Neural Networks",
      "snippet": "Deep learning architectures use...",
      "similarity": 0.82
    }
  ]
}
```

**Response Fields**:
- `response`: AI's answer to the question
- `sources`: Array of relevant notes used
  - `noteId`: UUID to navigate to note
  - `noteTitle`: Display name
  - `snippet`: Truncated chunk text (150 chars)
  - `similarity`: Cosine similarity score (0-1)

**Errors**:
- `400`: Missing or invalid message
- `429`: OpenAI rate limit exceeded
- `500`: OpenAI API error or database error

**Special Responses**:
- If no relevant notes found: "I couldn't find any relevant information..."
- Includes conversation history for context-aware responses

**Performance Notes**:
- Vector search: ~100-500ms
- GPT-4 response: ~2-5 seconds
- Total: ~3-6 seconds
- Cost: ~$0.01-0.03 per message (GPT-4)

**Example**:
```javascript
fetch('/api/chat', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    message: 'Summarize my notes about AI',
    conversationHistory: []
  })
})
  .then(res => res.json())
  .then(data => {
    console.log('AI:', data.response)
    console.log('Sources:', data.sources)
  })
```

---

## Documents API

### Upload Document

**Endpoint**: `POST /api/documents`

**Description**: Uploads a document file, extracts text content, stores the file in Supabase Storage, and generates embeddings. Supports PDF, Word, Excel, PowerPoint, and text files.

**Request**: `multipart/form-data`

**Form Fields**:
- `file` (required): File upload (max 10 MB)

**Supported File Types**:
- PDF: `.pdf`
- Word: `.docx`, `.doc`
- Excel: `.xlsx`, `.xls`
- PowerPoint: `.pptx`, `.ppt`
- Text: `.txt`

**Response** (201 Created):
```json
{
  "document": {
    "id": "123e4567-e89b-12d3-a456-426614174000",
    "title": "My Document",
    "content": "Extracted text content...",
    "type": "document",
    "file_type": "pdf",
    "file_url": "https://...supabase.co/storage/v1/object/public/documents/...",
    "original_filename": "report.pdf",
    "file_size_bytes": 524288,
    "extraction_status": "success",
    "tags": [],
    "created_at": "2025-01-15T10:30:00.000Z",
    "updated_at": "2025-01-15T10:30:00.000Z"
  },
  "message": "Document uploaded successfully"
}
```

**Response Fields**:
- `document.type`: Always "document" (vs "note")
- `document.file_type`: File extension (pdf, docx, xlsx, etc.)
- `document.file_url`: Public URL to download original file
- `document.original_filename`: Original uploaded filename
- `document.file_size_bytes`: File size in bytes
- `document.extraction_status`: "success", "partial", or "failed"
- `document.content`: Extracted text content

**Errors**:
- `400`: No file provided, invalid file type, or file too large
  ```json
  {
    "error": "Invalid file type. Supported: pdf, docx, xlsx, pptx, txt"
  }
  ```
- `413`: File exceeds 10 MB limit
  ```json
  {
    "error": "File too large. Maximum size is 10 MB"
  }
  ```
- `500`: Extraction failed, storage error, or database error
  ```json
  {
    "error": "Failed to extract text from file"
  }
  ```

**Processing Steps**:
1. Validate file type and size
2. Extract text content based on file type
3. Upload original file to Supabase Storage
4. Create document entry in database
5. Generate embeddings in background (async)

**Extraction Status**:
- `success`: All text extracted successfully
- `partial`: Some content extracted (e.g., scanned PDF with limited OCR)
- `failed`: Text extraction failed (file still stored)

**Side Effects**:
- File stored in Supabase Storage bucket `documents`
- Triggers `/api/embeddings/generate` (async, non-blocking)
- Embeddings may take 1-2 seconds to generate

**Example**:
```javascript
const formData = new FormData()
formData.append('file', fileInput.files[0])

fetch('/api/documents', {
  method: 'POST',
  body: formData
})
  .then(res => res.json())
  .then(data => {
    console.log('Document uploaded:', data.document)
    console.log('Extraction status:', data.document.extraction_status)
  })
```

---

### List All Documents

**Endpoint**: `GET /api/documents`

**Description**: Retrieves all uploaded documents sorted by creation date (most recent first). Returns metadata and extracted text.

**Request**: No body required

**Response** (200 OK):
```json
{
  "documents": [
    {
      "id": "123e4567-e89b-12d3-a456-426614174000",
      "title": "Q4 Report",
      "type": "document",
      "file_type": "pdf",
      "file_url": "https://...supabase.co/.../report.pdf",
      "original_filename": "q4-report.pdf",
      "file_size_bytes": 524288,
      "extraction_status": "success",
      "tags": ["reports", "2025"],
      "created_at": "2025-01-15T10:30:00.000Z",
      "updated_at": "2025-01-15T10:30:00.000Z"
    },
    {
      "id": "234e5678-e89b-12d3-a456-426614174001",
      "title": "Meeting Notes",
      "type": "document",
      "file_type": "docx",
      "file_url": "https://...supabase.co/.../notes.docx",
      "original_filename": "meeting-2025-01-10.docx",
      "file_size_bytes": 102400,
      "extraction_status": "success",
      "tags": [],
      "created_at": "2025-01-14T09:00:00.000Z",
      "updated_at": "2025-01-14T09:00:00.000Z"
    }
  ]
}
```

**Example**:
```javascript
fetch('/api/documents')
  .then(res => res.json())
  .then(data => console.log(data.documents))
```

---

### Get Single Document

**Endpoint**: `GET /api/documents/[id]`

**Description**: Retrieves a single document by ID with full extracted text content.

**Path Parameters**:
- `id`: Document UUID

**Response** (200 OK):
```json
{
  "document": {
    "id": "123e4567-e89b-12d3-a456-426614174000",
    "title": "Q4 Report",
    "content": "Full extracted text content from the document...",
    "type": "document",
    "file_type": "pdf",
    "file_url": "https://...supabase.co/.../report.pdf",
    "original_filename": "q4-report.pdf",
    "file_size_bytes": 524288,
    "extraction_status": "success",
    "tags": ["reports"],
    "created_at": "2025-01-15T10:30:00.000Z",
    "updated_at": "2025-01-15T10:30:00.000Z"
  }
}
```

**Errors**:
- `404`: Document not found
  ```json
  {
    "error": "Document not found"
  }
  ```
- `500`: Database error

**Example**:
```javascript
fetch('/api/documents/123e4567-e89b-12d3-a456-426614174000')
  .then(res => res.json())
  .then(data => console.log(data.document))
```

---

### Delete Document

**Endpoint**: `DELETE /api/documents/[id]`

**Description**: Deletes a document from the database and removes the file from Supabase Storage. Also deletes all associated embeddings.

**Path Parameters**:
- `id`: Document UUID

**Response** (200 OK):
```json
{
  "success": true
}
```

**Errors**:
- `500`: Database or storage error
  ```json
  {
    "error": "Failed to delete document"
  }
  ```

**Side Effects**:
- Deletes file from Supabase Storage (automatic via trigger)
- Cascade deletes all embeddings for this document
- Cannot be undone

**Example**:
```javascript
fetch('/api/documents/123e4567-e89b-12d3-a456-426614174000', {
  method: 'DELETE'
})
  .then(res => res.json())
  .then(data => console.log(data.success))
```

---

### Test Text Extraction

**Endpoint**: `POST /api/test-extract`

**Description**: Test endpoint to extract text from a file without saving it to the database. Useful for debugging extraction issues.

**Request**: `multipart/form-data`

**Form Fields**:
- `file` (required): File upload

**Response** (200 OK):
```json
{
  "success": true,
  "fileType": "pdf",
  "extractedText": "This is the extracted text content...",
  "textLength": 1547,
  "preview": "This is the extracted text content... (truncated to 500 chars)"
}
```

**Errors**:
- `400`: No file provided or unsupported file type
- `500`: Extraction error

**Example**:
```javascript
const formData = new FormData()
formData.append('file', fileInput.files[0])

fetch('/api/test-extract', {
  method: 'POST',
  body: formData
})
  .then(res => res.json())
  .then(data => {
    console.log('File type:', data.fileType)
    console.log('Preview:', data.preview)
  })
```

---

## Error Codes

### 400 Bad Request
**Cause**: Invalid request data (missing required fields, wrong types)

**Example**:
```json
{
  "error": "Title is required"
}
```

### 404 Not Found
**Cause**: Resource doesn't exist (note ID not found)

**Example**:
```json
{
  "error": "Note not found"
}
```

### 429 Too Many Requests
**Cause**: Rate limit exceeded (usually OpenAI API)

**Example**:
```json
{
  "error": "OpenAI API quota exceeded"
}
```

### 500 Internal Server Error
**Cause**: Server error (database, OpenAI API, unexpected error)

**Example**:
```json
{
  "error": "Failed to generate response"
}
```

---

## Rate Limits

### OpenAI API Limits

**Embeddings** (`text-embedding-ada-002`):
- Free tier: 3 requests/min, 200K tokens/day
- Paid tier: 3,000 requests/min, no daily limit

**Chat** (`gpt-4-turbo-preview`):
- Free tier: 3 requests/min, 40K tokens/day
- Paid tier: 10,000 requests/min, no daily limit

**Recommendations**:
- Upgrade to paid tier for production
- Implement client-side rate limiting
- Add retry logic with exponential backoff

### Supabase Limits

**Free tier**:
- 50,000 API requests/month
- 500 MB database storage
- 2 GB bandwidth

**Pro tier**:
- 5M API requests/month
- 8 GB database storage
- 250 GB bandwidth

---

## Cost Estimates

### Per Note (Average 1000 words)

- Embedding generation: ~$0.0001
- Storage: Negligible
- **Total**: ~$0.0001 per note

### Per Chat Message

- Embedding question: ~$0.00001
- GPT-4 response: ~$0.01-0.03
- **Total**: ~$0.01-0.03 per message

### Monthly Costs (Example: 100 users)

**Assumptions**:
- 10 notes per user per month = 1,000 notes
- 50 chat messages per user per month = 5,000 messages

**Costs**:
- Embeddings: 1,000 × $0.0001 = $0.10
- Chat: 5,000 × $0.02 = $100
- Supabase: Free tier (or $25/month Pro)
- **Total**: ~$100-125/month

---

## Optimization Tips

### Reduce Embedding Costs
- Only embed notes with substantial content (skip very short notes)
- Use larger chunk sizes (trade-off: less precise search)
- Batch embed during off-peak hours

### Reduce Chat Costs
- Use `gpt-3.5-turbo` instead of `gpt-4` (10x cheaper)
- Reduce `topK` parameter (fewer chunks = less tokens)
- Truncate conversation history after N messages

### Improve Performance
- Cache frequently asked questions
- Pre-generate embeddings for common queries
- Use Supabase's RPC function for vector search (see `vector-search-function.sql`)

---

## Testing

### cURL Examples

**Create note**:
```bash
curl -X POST http://localhost:3000/api/notes \
  -H "Content-Type: application/json" \
  -d '{
    "title": "Test Note",
    "content": "This is a test",
    "tags": ["test"]
  }'
```

**Get notes**:
```bash
curl http://localhost:3000/api/notes
```

**Chat**:
```bash
curl -X POST http://localhost:3000/api/chat \
  -H "Content-Type: application/json" \
  -d '{
    "message": "What are my test notes about?",
    "conversationHistory": []
  }'
```

### Postman Collection

Import this JSON into Postman:
```json
{
  "info": {
    "name": "Note AI App API",
    "schema": "https://schema.getpostman.com/json/collection/v2.1.0/collection.json"
  },
  "item": [
    {
      "name": "List Notes",
      "request": {
        "method": "GET",
        "url": "{{baseUrl}}/api/notes"
      }
    },
    {
      "name": "Create Note",
      "request": {
        "method": "POST",
        "url": "{{baseUrl}}/api/notes",
        "header": [{"key": "Content-Type", "value": "application/json"}],
        "body": {
          "mode": "raw",
          "raw": "{\"title\":\"Test\",\"content\":\"Content\",\"tags\":[]}"
        }
      }
    }
  ],
  "variable": [
    {"key": "baseUrl", "value": "http://localhost:3000"}
  ]
}
```

---

*Last updated: 2025-10-27*
