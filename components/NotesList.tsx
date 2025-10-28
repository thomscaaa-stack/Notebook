/**
 * NotesList Component
 *
 * Displays list of all notes and uploaded documents in the sidebar.
 * Features:
 * - Sorted by most recent
 * - Create new note button
 * - Upload file button
 * - Note/document selection
 * - Auto-refresh on changes
 * - File type icons for documents
 *
 * @module components/NotesList
 */

'use client'

import { useEffect, useState, useRef } from 'react'
import { Note } from '@/lib/supabase'
import { getFileIcon } from '@/lib/fileUtils'

interface NotesListProps {
  selectedNoteId: string | null
  onNoteSelect: (noteId: string) => void
  onNoteCreated: (noteId: string) => void
  refreshTrigger: number
}

interface Document extends Note {
  type: 'note' | 'document'
  file_type?: string
  original_filename?: string
}

export default function NotesList({
  selectedNoteId,
  onNoteSelect,
  onNoteCreated,
  refreshTrigger,
}: NotesListProps) {
  const [items, setItems] = useState<Document[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [uploading, setUploading] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  /**
   * Fetch notes and documents from API
   */
  const fetchItems = async () => {
    try {
      setLoading(true)
      setError(null)

      // Fetch both notes and documents
      const [notesRes, docsRes] = await Promise.all([
        fetch('/api/notes'),
        fetch('/api/documents')
      ])

      if (!notesRes.ok || !docsRes.ok) {
        throw new Error('Failed to fetch items')
      }

      const notesData = await notesRes.json()
      const docsData = await docsRes.json()

      // Combine and sort by created_at
      const notes = notesData.notes.map((n: Note) => ({ ...n, type: 'note' as const }))
      const docs = docsData.documents.map((d: any) => ({ ...d, type: 'document' as const }))
      const combined = [...notes, ...docs].sort((a, b) =>
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      )

      setItems(combined)
    } catch (err) {
      console.error('Error fetching items:', err)
      setError('Failed to load notes and documents')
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
      fetchItems() // Refresh list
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

  /**
   * Handle file upload
   */
  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return

    try {
      setUploading(true)
      setError(null)

      const formData = new FormData()
      formData.append('file', file)

      const response = await fetch('/api/documents', {
        method: 'POST',
        body: formData,
      })

      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error || 'Failed to upload file')
      }

      const result = await response.json()
      onNoteCreated(result.document.id)
      fetchItems() // Refresh list

      // Reset file input
      if (fileInputRef.current) {
        fileInputRef.current.value = ''
      }
    } catch (err) {
      console.error('Error uploading file:', err)
      setError(err instanceof Error ? err.message : 'Failed to upload file')
    } finally {
      setUploading(false)
    }
  }

  /**
   * Trigger file input click
   */
  const handleUploadClick = () => {
    fileInputRef.current?.click()
  }

  // Fetch items on mount and when refreshTrigger changes
  useEffect(() => {
    fetchItems()
  }, [refreshTrigger])

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="p-4 border-b border-gray-200">
        <h1 className="text-xl font-bold text-gray-900 mb-3">Notes</h1>

        {/* New Note Button */}
        <button
          onClick={handleCreateNote}
          disabled={creating}
          className="w-full px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:bg-blue-400 disabled:cursor-not-allowed mb-2"
        >
          {creating ? 'Creating...' : '+ New Note'}
        </button>

        {/* Upload File Button */}
        <button
          onClick={handleUploadClick}
          disabled={uploading}
          className="w-full px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors disabled:bg-green-400 disabled:cursor-not-allowed"
        >
          {uploading ? 'Uploading...' : '📎 Upload File'}
        </button>

        {/* Hidden file input */}
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.docx,.doc,.xlsx,.xls,.pptx,.ppt,.txt"
          onChange={handleFileUpload}
          className="hidden"
        />
      </div>

      {/* Error Message */}
      {error && (
        <div className="p-4 bg-red-50 border-b border-red-200">
          <p className="text-sm text-red-600">{error}</p>
        </div>
      )}

      {/* Items List */}
      <div className="flex-1 overflow-y-auto">
        {loading ? (
          <div className="p-4 text-center text-gray-500">
            <p>Loading...</p>
          </div>
        ) : items.length === 0 ? (
          <div className="p-4 text-center text-gray-500">
            <p className="mb-2">No notes or documents yet</p>
            <p className="text-sm">Create a note or upload a file to get started!</p>
          </div>
        ) : (
          <div className="divide-y divide-gray-100">
            {items.map((item) => (
              <button
                key={item.id}
                onClick={() => onNoteSelect(item.id)}
                className={`w-full text-left p-4 hover:bg-gray-50 transition-colors ${
                  selectedNoteId === item.id ? 'bg-blue-50 border-l-4 border-blue-600' : ''
                }`}
              >
                <div className="flex items-start gap-2">
                  {/* Icon */}
                  {item.type === 'document' && item.file_type && (
                    <span className="text-lg" title={item.file_type}>
                      {getFileIcon(item.file_type as any)}
                    </span>
                  )}
                  <div className="flex-1 min-w-0">
                    <h3 className="font-medium text-gray-900 truncate mb-1">
                      {item.title}
                    </h3>
                    {item.type === 'document' && item.original_filename && (
                      <p className="text-xs text-gray-400 truncate">
                        {item.original_filename}
                      </p>
                    )}
                    <p className="text-xs text-gray-500">
                      {formatDate(item.created_at)}
                    </p>
                    {item.tags && item.tags.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-2">
                        {item.tags.slice(0, 3).map((tag) => (
                          <span
                            key={tag}
                            className="px-2 py-0.5 text-xs bg-gray-100 text-gray-600 rounded"
                          >
                            {tag}
                          </span>
                        ))}
                        {item.tags.length > 3 && (
                          <span className="px-2 py-0.5 text-xs text-gray-400">
                            +{item.tags.length - 3}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
