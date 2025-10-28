/**
 * Document Detail API
 *
 * GET /api/documents/[id] - Get a specific document
 * DELETE /api/documents/[id] - Delete a document
 *
 * @module app/api/documents/[id]/route
 */

import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

interface RouteContext {
  params: Promise<{ id: string }>
}

/**
 * GET /api/documents/[id]
 *
 * Retrieve a specific document by ID
 */
export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params

    const { data: document, error } = await supabase
      .from('notes')
      .select('*')
      .eq('id', id)
      .eq('type', 'document')
      .single()

    if (error) {
      if (error.code === 'PGRST116') {
        return NextResponse.json({ error: 'Document not found' }, { status: 404 })
      }
      console.error('Error fetching document:', error)
      return NextResponse.json({ error: 'Failed to fetch document' }, { status: 500 })
    }

    return NextResponse.json({ document })
  } catch (error) {
    console.error('Error in GET /api/documents/[id]:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

/**
 * DELETE /api/documents/[id]
 *
 * Delete a document and its associated embeddings
 * The trigger will automatically delete the file from storage
 */
export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params

    console.log('🗑️ Deleting document:', id)

    // Delete from database (trigger will handle storage cleanup)
    const { error } = await supabase
      .from('notes')
      .delete()
      .eq('id', id)
      .eq('type', 'document')

    if (error) {
      console.error('Error deleting document:', error)
      return NextResponse.json(
        { error: 'Failed to delete document' },
        { status: 500 }
      )
    }

    console.log('✅ Document deleted successfully')

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Error in DELETE /api/documents/[id]:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}
