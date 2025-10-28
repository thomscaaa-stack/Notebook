/**
 * Note API - Individual Note Operations
 *
 * GET    /api/notes/[id] - Get single note
 * PUT    /api/notes/[id] - Update note
 * DELETE /api/notes/[id] - Delete note
 *
 * @module api/notes/[id]
 */

import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'

/**
 * Route parameters type
 */
interface RouteParams {
  params: Promise<{
    id: string
  }>
}

/**
 * GET /api/notes/[id]
 *
 * Retrieves a single note by ID with full content.
 *
 * @param id - Note UUID
 * @returns Full note object
 *
 * @example
 * fetch('/api/notes/123e4567-e89b-12d3-a456-426614174000')
 *   .then(res => res.json())
 *   .then(note => console.log(note))
 */
export async function GET(
  request: NextRequest,
  { params }: RouteParams
) {
  try {
    const { id } = await params

    const { data: note, error } = await supabase
      .from('notes')
      .select('*')
      .eq('id', id)
      .single()

    if (error || !note) {
      return NextResponse.json(
        { error: 'Note not found' },
        { status: 404 }
      )
    }

    return NextResponse.json(note)
  } catch (error) {
    console.error('Unexpected error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

/**
 * PUT /api/notes/[id]
 *
 * Updates an existing note and regenerates embeddings.
 *
 * Request body:
 * {
 *   title?: string
 *   content?: string
 *   tags?: string[]
 * }
 *
 * At least one field must be provided.
 *
 * Side effects:
 * - Deletes old embeddings
 * - Triggers new embedding generation
 * - Updates updated_at timestamp (automatic via trigger)
 *
 * @example
 * fetch('/api/notes/123', {
 *   method: 'PUT',
 *   headers: { 'Content-Type': 'application/json' },
 *   body: JSON.stringify({
 *     title: 'Updated Title',
 *     content: 'New content'
 *   })
 * })
 */
export async function PUT(
  request: NextRequest,
  { params }: RouteParams
) {
  try {
    const { id } = await params
    const body = await request.json()
    const { title, content, tags } = body

    // Validate at least one field provided
    if (
      title === undefined &&
      content === undefined &&
      tags === undefined
    ) {
      return NextResponse.json(
        { error: 'At least one field (title, content, tags) must be provided' },
        { status: 400 }
      )
    }

    // Build update object
    const updates: Record<string, unknown> = {}
    if (title !== undefined) {
      if (typeof title !== 'string' || title.trim().length === 0) {
        return NextResponse.json(
          { error: 'Title must be a non-empty string' },
          { status: 400 }
        )
      }
      updates.title = title.trim()
    }
    if (content !== undefined) {
      if (typeof content !== 'string') {
        return NextResponse.json(
          { error: 'Content must be a string' },
          { status: 400 }
        )
      }
      updates.content = content
    }
    if (tags !== undefined) {
      if (!Array.isArray(tags)) {
        return NextResponse.json(
          { error: 'Tags must be an array' },
          { status: 400 }
        )
      }
      updates.tags = tags
    }

    // Update note
    const { data: note, error } = await supabase
      .from('notes')
      .update(updates)
      .eq('id', id)
      .select()
      .single()

    if (error || !note) {
      return NextResponse.json(
        { error: 'Note not found or update failed' },
        { status: 404 }
      )
    }

    // If content changed, regenerate embeddings
    if (content !== undefined) {
      // Delete old embeddings
      await supabase.from('note_embeddings').delete().eq('note_id', id)

      // Trigger new embedding generation (async)
      if (content.trim().length > 0) {
        triggerEmbeddingGeneration(id, content).catch((err) => {
          console.error('Background embedding generation failed:', err)
        })
      }
    }

    return NextResponse.json(note)
  } catch (error) {
    console.error('Unexpected error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

/**
 * DELETE /api/notes/[id]
 *
 * Deletes a note and all its embeddings (cascade delete).
 *
 * @returns Success message
 *
 * @example
 * fetch('/api/notes/123', { method: 'DELETE' })
 *   .then(res => res.json())
 *   .then(data => console.log(data.success))
 */
export async function DELETE(
  request: NextRequest,
  { params }: RouteParams
) {
  try {
    const { id } = await params

    // Delete note (embeddings cascade delete automatically)
    const { error } = await supabase
      .from('notes')
      .delete()
      .eq('id', id)

    if (error) {
      console.error('Database error:', error)
      return NextResponse.json(
        { error: 'Failed to delete note' },
        { status: 500 }
      )
    }

    return NextResponse.json({ success: true })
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
 */
async function triggerEmbeddingGeneration(
  noteId: string,
  content: string
): Promise<void> {
  try {
    const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'

    await fetch(`${baseUrl}/api/embeddings/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ noteId, content }),
    })
  } catch (error) {
    console.error('Failed to trigger embedding generation:', error)
  }
}
