/**
 * Embeddings Generation API
 *
 * POST /api/embeddings/generate - Generate embeddings for a note
 *
 * Internal API called after note creation/update.
 * Chunks text and generates vector embeddings for semantic search.
 *
 * @module api/embeddings/generate
 */

import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'
import { batchGenerateEmbeddings } from '@/lib/openai'
import { chunkText, getChunkStats } from '@/lib/chunking'

/**
 * POST /api/embeddings/generate
 *
 * Chunks note content and generates embeddings for each chunk.
 *
 * Process:
 * 1. Delete existing embeddings for this note
 * 2. Chunk content into ~800 char pieces with 200 char overlap
 * 3. Generate embeddings via OpenAI (batch request)
 * 4. Store in note_embeddings table
 *
 * Request body:
 * {
 *   noteId: string (required) - Note UUID
 *   content: string (required) - Note content to embed
 * }
 *
 * @returns Success status and stats
 *
 * @example
 * fetch('/api/embeddings/generate', {
 *   method: 'POST',
 *   headers: { 'Content-Type': 'application/json' },
 *   body: JSON.stringify({
 *     noteId: '123e4567-e89b-12d3-a456-426614174000',
 *     content: 'Long note content here...'
 *   })
 * })
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { noteId, content } = body

    // Validation
    if (!noteId || typeof noteId !== 'string') {
      return NextResponse.json(
        { error: 'noteId is required and must be a string' },
        { status: 400 }
      )
    }

    if (!content || typeof content !== 'string') {
      return NextResponse.json(
        { error: 'content is required and must be a string' },
        { status: 400 }
      )
    }

    // Verify note exists
    const { data: note, error: noteError } = await supabase
      .from('notes')
      .select('id')
      .eq('id', noteId)
      .single()

    if (noteError || !note) {
      return NextResponse.json(
        { error: 'Note not found' },
        { status: 404 }
      )
    }

    // Delete existing embeddings for this note
    const { error: deleteError } = await supabase
      .from('note_embeddings')
      .delete()
      .eq('note_id', noteId)

    if (deleteError) {
      console.error('Error deleting old embeddings:', deleteError)
      // Continue anyway - we'll overwrite
    }

    // Handle empty content
    if (content.trim().length === 0) {
      return NextResponse.json({
        success: true,
        chunksCreated: 0,
        message: 'No content to embed',
      })
    }

    // Chunk the content
    const chunks = chunkText(content)

    if (chunks.length === 0) {
      return NextResponse.json({
        success: true,
        chunksCreated: 0,
        message: 'Content too short to chunk',
      })
    }

    console.log(`Generating embeddings for ${chunks.length} chunks...`)
    const stats = getChunkStats(chunks)
    console.log('Chunk stats:', stats)

    // Generate embeddings for all chunks (batch request)
    const chunkTexts = chunks.map((chunk) => chunk.text)
    const embeddings = await batchGenerateEmbeddings(chunkTexts)

    // Prepare records for insertion
    const embeddingRecords = chunks.map((chunk, index) => ({
      note_id: noteId,
      chunk_text: chunk.text,
      chunk_index: chunk.index,
      embedding: embeddings[index], // pgvector accepts array
    }))

    // Insert all embeddings
    const { error: insertError } = await supabase
      .from('note_embeddings')
      .insert(embeddingRecords)

    if (insertError) {
      console.error('Error inserting embeddings:', insertError)
      return NextResponse.json(
        { error: 'Failed to store embeddings' },
        { status: 500 }
      )
    }

    console.log(`✅ Successfully created ${chunks.length} embeddings for note ${noteId}`)

    return NextResponse.json({
      success: true,
      chunksCreated: chunks.length,
      stats: {
        totalChunks: stats.count,
        avgChunkSize: stats.avgSize,
        totalTokens: stats.totalTokens,
        estimatedCost: `$${stats.estimatedCost.toFixed(4)}`,
      },
    })
  } catch (error) {
    console.error('Unexpected error generating embeddings:', error)

    // Check if it's an OpenAI error
    if (error instanceof Error && error.message.includes('API')) {
      return NextResponse.json(
        { error: 'OpenAI API error. Check your API key and quota.' },
        { status: 500 }
      )
    }

    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}
