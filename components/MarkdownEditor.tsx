/**
 * MarkdownEditor Component
 *
 * Markdown editor with live preview.
 * Features:
 * - Edit/Preview mode toggle
 * - Auto-save (debounced)
 * - Tag management
 * - Delete note
 *
 * @module components/MarkdownEditor
 */

'use client'

import { useEffect, useState, useCallback } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Note } from '@/lib/supabase'
import { getFileIcon } from '@/lib/fileUtils'

interface Document extends Note {
  type?: 'note' | 'document'
  file_type?: string
  original_filename?: string
  file_url?: string
  file_size_bytes?: number
  extraction_status?: string
}

interface MarkdownEditorProps {
  noteId: string | null
  onNoteDeleted: () => void
}

export default function MarkdownEditor({
  noteId,
  onNoteDeleted,
}: MarkdownEditorProps) {
  const [note, setNote] = useState<Document | null>(null)
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [tags, setTags] = useState<string[]>([])
  const [newTag, setNewTag] = useState('')
  const [mode, setMode] = useState<'edit' | 'preview'>('edit')
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  /**
   * Fetch note data
   */
  const fetchNote = async (id: string) => {
    try {
      setLoading(true)
      setError(null)

      const response = await fetch(`/api/notes/${id}`)
      if (!response.ok) {
        throw new Error('Failed to fetch note')
      }

      const data = await response.json()
      setNote(data)
      setTitle(data.title)
      setContent(data.content)
      setTags(data.tags || [])
    } catch (err) {
      console.error('Error fetching note:', err)
      setError('Failed to load note')
    } finally {
      setLoading(false)
    }
  }

  /**
   * Save note (debounced)
   */
  const saveNote = useCallback(
    async (updates: { title?: string; content?: string; tags?: string[] }) => {
      if (!noteId) return

      try {
        setSaving(true)
        setError(null)

        const response = await fetch(`/api/notes/${noteId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(updates),
        })

        if (!response.ok) {
          throw new Error('Failed to save note')
        }

        const updated = await response.json()
        setNote(updated)
      } catch (err) {
        console.error('Error saving note:', err)
        setError('Failed to save note')
      } finally {
        setSaving(false)
      }
    },
    [noteId]
  )

  /**
   * Delete note or document
   */
  const handleDelete = async () => {
    if (!noteId || !note) return

    const itemType = note.type === 'document' ? 'document' : 'note'
    if (!confirm(`Are you sure you want to delete this ${itemType}?`)) {
      return
    }

    try {
      const endpoint = note.type === 'document' ? `/api/documents/${noteId}` : `/api/notes/${noteId}`
      const response = await fetch(endpoint, {
        method: 'DELETE',
      })

      if (!response.ok) {
        throw new Error(`Failed to delete ${itemType}`)
      }

      onNoteDeleted()
    } catch (err) {
      console.error('Error deleting:', err)
      setError(`Failed to delete ${itemType}`)
    }
  }

  /**
   * Format file size for display
   */
  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  }

  /**
   * Add tag
   */
  const handleAddTag = () => {
    if (!newTag.trim() || tags.includes(newTag.trim())) {
      return
    }

    const updatedTags = [...tags, newTag.trim()]
    setTags(updatedTags)
    setNewTag('')
    saveNote({ tags: updatedTags })
  }

  /**
   * Remove tag
   */
  const handleRemoveTag = (tagToRemove: string) => {
    const updatedTags = tags.filter((tag) => tag !== tagToRemove)
    setTags(updatedTags)
    saveNote({ tags: updatedTags })
  }

  /**
   * Debounced auto-save on title/content change
   */
  useEffect(() => {
    if (!note) return

    const timer = setTimeout(() => {
      const hasChanges =
        title !== note.title || content !== note.content

      if (hasChanges) {
        saveNote({ title, content })
      }
    }, 500) // 500ms debounce

    return () => clearTimeout(timer)
  }, [title, content, note, saveNote])

  /**
   * Load note when noteId changes
   */
  useEffect(() => {
    if (noteId) {
      fetchNote(noteId)
    } else {
      setNote(null)
      setTitle('')
      setContent('')
      setTags([])
    }
  }, [noteId])

  // No note selected
  if (!noteId) {
    return (
      <div className="flex items-center justify-center h-full text-gray-400">
        <div className="text-center">
          <svg
            className="mx-auto h-12 w-12 text-gray-300 mb-4"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
            />
          </svg>
          <p>Select a note to start editing</p>
        </div>
      </div>
    )
  }

  // Loading state
  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-gray-500">Loading note...</p>
      </div>
    )
  }

  const isDocument = note?.type === 'document'

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="p-4 border-b border-gray-200 flex items-center justify-between">
        <div className="flex-1 flex items-center gap-3">
          {isDocument && note.file_type && (
            <span className="text-2xl" title={note.file_type}>
              {getFileIcon(note.file_type as any)}
            </span>
          )}
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="text-2xl font-bold border-none outline-none flex-1"
            placeholder={isDocument ? 'Document Title' : 'Untitled Note'}
            disabled={isDocument}
          />
          {saving && (
            <span className="text-sm text-gray-400">Saving...</span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {/* Download Button (Documents only) */}
          {isDocument && note.file_url && (
            <a
              href={note.file_url}
              download={note.original_filename}
              className="px-3 py-1 bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors"
            >
              ⬇ Download Original
            </a>
          )}

          {/* Mode Toggle (Notes only) */}
          {!isDocument && (
            <div className="flex bg-gray-100 rounded-lg p-1">
              <button
                onClick={() => setMode('edit')}
                className={`px-3 py-1 rounded ${
                  mode === 'edit'
                    ? 'bg-white shadow-sm'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                Edit
              </button>
              <button
                onClick={() => setMode('preview')}
                className={`px-3 py-1 rounded ${
                  mode === 'preview'
                    ? 'bg-white shadow-sm'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                Preview
              </button>
            </div>
          )}

          {/* Delete Button */}
          <button
            onClick={handleDelete}
            className="px-3 py-1 text-red-600 hover:bg-red-50 rounded transition-colors"
          >
            Delete
          </button>
        </div>
      </div>

      {/* Document Metadata (Documents only) */}
      {isDocument && (
        <div className="px-4 py-2 bg-gray-50 border-b border-gray-200 text-sm text-gray-600">
          <div className="flex items-center gap-4">
            {note.original_filename && (
              <span>📎 {note.original_filename}</span>
            )}
            {note.file_size_bytes && (
              <span>📏 {formatFileSize(note.file_size_bytes)}</span>
            )}
            {note.extraction_status && (
              <span className={`px-2 py-0.5 rounded ${
                note.extraction_status === 'success' ? 'bg-green-100 text-green-800' :
                note.extraction_status === 'partial' ? 'bg-yellow-100 text-yellow-800' :
                'bg-red-100 text-red-800'
              }`}>
                {note.extraction_status === 'success' ? '✓ Extracted' :
                 note.extraction_status === 'partial' ? '⚠ Partial extraction' :
                 '✗ Extraction failed'}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Tags */}
      <div className="p-4 border-b border-gray-200">
        <div className="flex flex-wrap gap-2 items-center">
          {tags.map((tag) => (
            <span
              key={tag}
              className="inline-flex items-center gap-1 px-3 py-1 bg-blue-100 text-blue-800 rounded-full text-sm"
            >
              {tag}
              {!isDocument && (
                <button
                  onClick={() => handleRemoveTag(tag)}
                  className="hover:text-blue-900"
                >
                  ×
                </button>
              )}
            </span>
          ))}
          {!isDocument && (
            <input
              type="text"
              value={newTag}
              onChange={(e) => setNewTag(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  handleAddTag()
                }
              }}
              placeholder="Add tag..."
              className="px-3 py-1 border border-gray-300 rounded-full text-sm outline-none focus:border-blue-500"
            />
          )}
        </div>
      </div>

      {/* Error Message */}
      {error && (
        <div className="p-4 bg-red-50 border-b border-red-200">
          <p className="text-sm text-red-600">{error}</p>
        </div>
      )}

      {/* Editor / Preview / Document View */}
      <div className="flex-1 overflow-y-auto p-6">
        {isDocument ? (
          /* Document View (Read-only, styled like a document) */
          <div className="max-w-4xl mx-auto">
            {content ? (
              <div className="bg-white shadow-lg rounded-lg p-8 border border-gray-200">
                <div className="prose prose-sm max-w-none">
                  <div className="whitespace-pre-wrap leading-relaxed text-gray-800">
                    {content}
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-center py-12">
                <p className="text-gray-400 italic">No extracted text available</p>
                {note.extraction_status === 'failed' && (
                  <p className="text-sm text-red-500 mt-2">Text extraction failed for this document</p>
                )}
              </div>
            )}
          </div>
        ) : (
          /* Note Editor/Preview */
          mode === 'edit' ? (
            <textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Start writing in markdown..."
              className="w-full h-full resize-none border-none outline-none font-mono text-sm"
            />
          ) : (
            <div className="prose max-w-none">
              {content ? (
                <ReactMarkdown remarkPlugins={[remarkGfm]}>
                  {content}
                </ReactMarkdown>
              ) : (
                <p className="text-gray-400 italic">No content yet</p>
              )}
            </div>
          )
        )}
      </div>
    </div>
  )
}
