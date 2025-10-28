/**
 * NotesList Component
 *
 * Displays list of all notes in the sidebar.
 * Features:
 * - Sorted by most recent
 * - Create new note button
 * - Note selection
 * - Auto-refresh on changes
 *
 * @module components/NotesList
 */

'use client'

import { useEffect, useState } from 'react'
import { Note } from '@/lib/supabase'

interface NotesListProps {
  selectedNoteId: string | null
  onNoteSelect: (noteId: string) => void
  onNoteCreated: (noteId: string) => void
  refreshTrigger: number
}

export default function NotesList({
  selectedNoteId,
  onNoteSelect,
  onNoteCreated,
  refreshTrigger,
}: NotesListProps) {
  const [notes, setNotes] = useState<Note[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)

  /**
   * Fetch notes from API
   */
  const fetchNotes = async () => {
    try {
      setLoading(true)
      setError(null)

      const response = await fetch('/api/notes')
      if (!response.ok) {
        throw new Error('Failed to fetch notes')
      }

      const data = await response.json()
      setNotes(data.notes)
    } catch (err) {
      console.error('Error fetching notes:', err)
      setError('Failed to load notes')
    } finally {
      setLoading(false)
    }
  }

  /**
   * Create new note
   */
  const handleCreateNote = async () => {
    try {
      setCreating(true)
      setError(null)

      const response = await fetch('/api/notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: 'Untitled Note',
          content: '',
          tags: [],
        }),
      })

      if (!response.ok) {
        throw new Error('Failed to create note')
      }

      const newNote = await response.json()
      onNoteCreated(newNote.id)
      fetchNotes() // Refresh list
    } catch (err) {
      console.error('Error creating note:', err)
      setError('Failed to create note')
    } finally {
      setCreating(false)
    }
  }

  /**
   * Format date for display
   */
  const formatDate = (dateString: string) => {
    const date = new Date(dateString)
    const now = new Date()
    const diffMs = now.getTime() - date.getTime()
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24))

    if (diffDays === 0) return 'Today'
    if (diffDays === 1) return 'Yesterday'
    if (diffDays < 7) return `${diffDays} days ago`

    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    })
  }

  // Fetch notes on mount and when refreshTrigger changes
  useEffect(() => {
    fetchNotes()
  }, [refreshTrigger])

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="p-4 border-b border-gray-200">
        <h1 className="text-xl font-bold text-gray-900 mb-3">Notes</h1>
        <button
          onClick={handleCreateNote}
          disabled={creating}
          className="w-full px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:bg-blue-400 disabled:cursor-not-allowed"
        >
          {creating ? 'Creating...' : '+ New Note'}
        </button>
      </div>

      {/* Error Message */}
      {error && (
        <div className="p-4 bg-red-50 border-b border-red-200">
          <p className="text-sm text-red-600">{error}</p>
        </div>
      )}

      {/* Notes List */}
      <div className="flex-1 overflow-y-auto">
        {loading ? (
          <div className="p-4 text-center text-gray-500">
            <p>Loading notes...</p>
          </div>
        ) : notes.length === 0 ? (
          <div className="p-4 text-center text-gray-500">
            <p className="mb-2">No notes yet</p>
            <p className="text-sm">Create your first note to get started!</p>
          </div>
        ) : (
          <div className="divide-y divide-gray-100">
            {notes.map((note) => (
              <button
                key={note.id}
                onClick={() => onNoteSelect(note.id)}
                className={`w-full text-left p-4 hover:bg-gray-50 transition-colors ${
                  selectedNoteId === note.id ? 'bg-blue-50 border-l-4 border-blue-600' : ''
                }`}
              >
                <h3 className="font-medium text-gray-900 truncate mb-1">
                  {note.title}
                </h3>
                <p className="text-xs text-gray-500">
                  {formatDate(note.created_at)}
                </p>
                {note.tags && note.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-2">
                    {note.tags.slice(0, 3).map((tag) => (
                      <span
                        key={tag}
                        className="px-2 py-0.5 text-xs bg-gray-100 text-gray-600 rounded"
                      >
                        {tag}
                      </span>
                    ))}
                    {note.tags.length > 3 && (
                      <span className="px-2 py-0.5 text-xs text-gray-400">
                        +{note.tags.length - 3}
                      </span>
                    )}
                  </div>
                )}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
