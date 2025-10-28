/**
 * Notes API - List and Create
 *
 * GET  /api/notes - List all notes
 * POST /api/notes - Create a new note
 *
 * @module api/notes
 */

import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'

/**
 * GET /api/notes
 *
 * Retrieves all notes, sorted by most recent first.
 * Returns basic metadata only (no full content for performance).
 *
 * @returns Array of notes with id, title, tags, timestamps
 *
 * @example
 * fetch('/api/notes')
 *   .then(res => res.json())
 *   .then(data => console.log(data.notes))
 */
export async function GET() {
  try {
    const { data: notes, error } = await supabase
      .from('notes')
      .select('id, title, tags, created_at, updated_at')
      .eq('type', 'note')  // Only fetch notes, not documents
      .order('created_at', { ascending: false })

    if (error) {
      console.error('Database error:', error)
      return NextResponse.json(
        { error: 'Failed to fetch notes' },
        { status: 500 }
      )
    }

    return NextResponse.json({ notes })
  } catch (error) {
    console.error('Unexpected error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

/**
 * POST /api/notes
 *
 * Creates a new note and triggers async embedding generation.
 *
 * Request body:
 * {
 *   title: string (required)
 *   content: string (optional, default: '')
 *   tags: string[] (optional, default: [])
 * }
 *
 * @returns Created note object
 *
 * Side effects:
 * - Triggers /api/embeddings/generate in background
 * - Does not wait for embeddings to complete
 *
 * @example
 * fetch('/api/notes', {
 *   method: 'POST',
 *   headers: { 'Content-Type': 'application/json' },
 *   body: JSON.stringify({
 *     title: 'My Note',
 *     content: 'Note content here',
 *     tags: ['work']
 *   })
 * })
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { title, content = '', tags = [] } = body

    // Validation
    if (!title || typeof title !== 'string' || title.trim().length === 0) {
      return NextResponse.json(
        { error: 'Title is required' },
        { status: 400 }
      )
    }

    if (typeof content !== 'string') {
      return NextResponse.json(
        { error: 'Content must be a string' },
        { status: 400 }
      )
    }

    if (!Array.isArray(tags)) {
      return NextResponse.json(
        { error: 'Tags must be an array' },
        { status: 400 }
      )
    }

    // Insert note
    const { data: note, error } = await supabase
      .from('notes')
      .insert({
        title: title.trim(),
        content,
        tags,
        type: 'note',  // Explicitly set type to 'note'
      })
      .select()
      .single()

    if (error) {
      console.error('Database error:', error)
      return NextResponse.json(
        { error: 'Failed to create note' },
        { status: 500 }
      )
    }

    // Trigger embedding generation (async, don't wait)
    if (content.trim().length > 0) {
      triggerEmbeddingGeneration(note.id, content).catch((err) => {
        console.error('Background embedding generation failed:', err)
        // Don't fail the request if embedding fails
      })
    }

    return NextResponse.json(note, { status: 201 })
  } catch (error) {
    console.error('Unexpected error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

/**
 * Trigger embedding generation in background
 *
 * Calls the embeddings API without waiting for response.
 * Errors are logged but don't affect note creation.
 *
 * @param noteId - Note ID to generate embeddings for
 * @param content - Note content to embed
 */
async function triggerEmbeddingGeneration(
  noteId: string,
  content: string
): Promise<void> {
  try {
    // Use absolute URL for server-side fetch
    const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'

    await fetch(`${baseUrl}/api/embeddings/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ noteId, content }),
    })
  } catch (error) {
    // Log but don't throw - this is a background operation
    console.error('Failed to trigger embedding generation:', error)
  }
}
