/**
 * Document Upload API
 *
 * Handles file uploads, text extraction, storage, and embedding generation
 *
 * POST /api/documents - Upload a new document
 * GET /api/documents - List all documents
 *
 * @module app/api/documents/route
 */

import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'
import { extractTextFromFile, getFileType, validateFileSize } from '@/lib/textExtraction'
import { chunkText } from '@/lib/chunking'
import { generateEmbedding } from '@/lib/openai'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * GET /api/documents
 *
 * Retrieve all documents from database
 */
export async function GET() {
  try {
    const { data: documents, error } = await supabase
      .from('notes')
      .select('id, title, file_type, original_filename, file_size_bytes, extraction_status, created_at, updated_at')
      .eq('type', 'document')
      .order('created_at', { ascending: false })

    if (error) {
      console.error('Error fetching documents:', error)
      return NextResponse.json({ error: 'Failed to fetch documents' }, { status: 500 })
    }

    return NextResponse.json({ documents })
  } catch (error) {
    console.error('Error in GET /api/documents:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

/**
 * POST /api/documents
 *
 * Upload a new document:
 * 1. Validate file
 * 2. Extract text
 * 3. Upload to Supabase Storage
 * 4. Create database entry
 * 5. Generate embeddings
 */
export async function POST(request: NextRequest) {
  try {
    // Parse multipart form data
    const formData = await request.formData()
    const file = formData.get('file') as File | null

    if (!file) {
      return NextResponse.json(
        { error: 'No file provided' },
        { status: 400 }
      )
    }

    console.log('📁 Uploading document:', file.name, 'Size:', file.size, 'bytes')

    // Validate file size (10MB max)
    if (!validateFileSize(file.size)) {
      return NextResponse.json(
        { error: 'File size exceeds 10MB limit' },
        { status: 400 }
      )
    }

    // Get file type from extension
    const fileType = getFileType(file.name)
    if (!fileType) {
      return NextResponse.json(
        {
          error: 'Unsupported file type',
          supportedTypes: ['pdf', 'docx', 'doc', 'xlsx', 'xls', 'pptx', 'ppt', 'txt']
        },
        { status: 400 }
      )
    }

    // Convert file to buffer for text extraction
    const arrayBuffer = await file.arrayBuffer()
    const buffer = Buffer.from(arrayBuffer)

    console.log('🔍 Extracting text from', fileType, 'file...')

    // Extract text
    const extractionResult = await extractTextFromFile(buffer, fileType)

    if (!extractionResult.success) {
      return NextResponse.json(
        {
          error: 'Failed to extract text from file',
          details: extractionResult.error
        },
        { status: 400 }
      )
    }

    console.log('✅ Text extracted:', extractionResult.text.length, 'characters')

    // Generate a unique filename for storage
    const timestamp = Date.now()
    const sanitizedFilename = file.name.replace(/[^a-zA-Z0-9.-]/g, '_')
    const storagePath = `documents/${timestamp}_${sanitizedFilename}`

    console.log('☁️ Uploading to Supabase Storage:', storagePath)

    // Upload file to Supabase Storage
    const { data: storageData, error: storageError } = await supabase.storage
      .from('documents')
      .upload(storagePath, buffer, {
        contentType: file.type,
        upsert: false
      })

    if (storageError) {
      console.error('Storage upload error:', storageError)
      return NextResponse.json(
        { error: 'Failed to upload file to storage', details: storageError.message },
        { status: 500 }
      )
    }

    console.log('✅ File uploaded to storage:', storageData.path)

    // Get public URL for the file
    const { data: urlData } = supabase.storage
      .from('documents')
      .getPublicUrl(storagePath)

    const fileUrl = urlData.publicUrl

    // Create title from filename (remove extension)
    const title = file.name.replace(/\.[^/.]+$/, '')

    console.log('💾 Creating database entry...')

    // Create document entry in database
    const { data: document, error: dbError } = await supabase
      .from('notes')
      .insert({
        title,
        content: extractionResult.text,
        type: 'document',
        file_type: fileType,
        file_url: fileUrl,
        original_filename: file.name,
        file_size_bytes: file.size,
        extraction_status: extractionResult.status,
        tags: [] // Can be extended to extract tags from document
      })
      .select()
      .single()

    if (dbError) {
      console.error('Database insert error:', dbError)

      // Clean up storage if database insert fails
      await supabase.storage.from('documents').remove([storagePath])

      return NextResponse.json(
        { error: 'Failed to save document metadata', details: dbError.message },
        { status: 500 }
      )
    }

    console.log('✅ Document created:', document.id)

    // Generate embeddings in the background (don't await)
    if (extractionResult.text.length > 0) {
      console.log('🧠 Generating embeddings...')
      generateEmbeddingsForDocument(document.id, extractionResult.text)
        .catch(err => console.error('Background embedding generation failed:', err))
    }

    return NextResponse.json({
      success: true,
      document: {
        id: document.id,
        title: document.title,
        file_type: document.file_type,
        original_filename: document.original_filename,
        file_size_bytes: document.file_size_bytes,
        extraction_status: document.extraction_status,
        created_at: document.created_at
      }
    }, { status: 201 })

  } catch (error) {
    console.error('Error in POST /api/documents:', error)
    return NextResponse.json(
      {
        error: 'Failed to process document upload',
        details: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    )
  }
}

/**
 * Generate embeddings for a document (background task)
 */
async function generateEmbeddingsForDocument(documentId: string, text: string) {
  try {
    console.log(`🧠 Starting embedding generation for document ${documentId}`)

    // Chunk the text
    const chunks = chunkText(text)
    console.log(`📝 Created ${chunks.length} chunks`)

    if (chunks.length === 0) {
      console.log('⚠️ No chunks to embed')
      return
    }

    // Generate embeddings for each chunk
    const embeddingPromises = chunks.map(async (chunk, index) => {
      const embedding = await generateEmbedding(chunk.text)

      return {
        note_id: documentId,
        chunk_text: chunk.text,
        chunk_index: index,
        embedding
      }
    })

    const embeddings = await Promise.all(embeddingPromises)

    // Insert embeddings into database
    const { error } = await supabase
      .from('note_embeddings')
      .insert(embeddings)

    if (error) {
      console.error('Failed to insert embeddings:', error)
      throw error
    }

    console.log(`✅ Successfully generated ${embeddings.length} embeddings for document ${documentId}`)

  } catch (error) {
    console.error('Error generating embeddings for document:', error)
    throw error
  }
}
