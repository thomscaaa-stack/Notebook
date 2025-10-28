/**
 * Main Page - Note-Taking App with AI Chat
 *
 * Three-panel layout:
 * - Left: Notes list
 * - Center: Markdown editor
 * - Right: AI chat
 *
 * @module app/page
 */

'use client'

import { useState } from 'react'
import NotesList from '@/components/NotesList'
import MarkdownEditor from '@/components/MarkdownEditor'
import AIChat from '@/components/AIChat'

export default function Home() {
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null)
  const [refreshTrigger, setRefreshTrigger] = useState(0)

  /**
   * Handle note selection from sidebar
   */
  const handleNoteSelect = (noteId: string) => {
    setSelectedNoteId(noteId)
  }

  /**
   * Handle note creation - refresh list and select new note
   */
  const handleNoteCreated = (noteId: string) => {
    setRefreshTrigger((prev) => prev + 1)
    setSelectedNoteId(noteId)
  }

  /**
   * Handle note deletion - clear selection and refresh
   */
  const handleNoteDeleted = () => {
    setSelectedNoteId(null)
    setRefreshTrigger((prev) => prev + 1)
  }

  return (
    <div className="flex h-screen bg-gray-50">
      {/* Left Panel: Notes List */}
      <div className="w-64 bg-white border-r border-gray-200 flex-shrink-0">
        <NotesList
          selectedNoteId={selectedNoteId}
          onNoteSelect={handleNoteSelect}
          onNoteCreated={handleNoteCreated}
          refreshTrigger={refreshTrigger}
        />
      </div>

      {/* Center Panel: Markdown Editor */}
      <div className="flex-1 bg-white">
        <MarkdownEditor
          noteId={selectedNoteId}
          onNoteDeleted={handleNoteDeleted}
        />
      </div>

      {/* Right Panel: AI Chat */}
      <div className="w-96 bg-gray-50 border-l border-gray-200 flex-shrink-0">
        <AIChat onNoteSelect={handleNoteSelect} />
      </div>
    </div>
  )
}
