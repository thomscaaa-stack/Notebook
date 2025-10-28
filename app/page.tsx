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
import LiquidEther from '@/components/LiquidEther'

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
    <div className="relative flex h-screen bg-gray-50">
      {/* Animated Background */}
      <div className="fixed inset-0 z-0">
        <LiquidEther
          colors={['#5227FF', '#FF9FFC', '#B19EEF']}
          mouseForce={20}
          cursorSize={100}
          isViscous={false}
          viscous={30}
          iterationsViscous={32}
          iterationsPoisson={32}
          resolution={0.5}
          isBounce={false}
          autoDemo={true}
          autoSpeed={0.5}
          autoIntensity={2.2}
          takeoverDuration={0.25}
          autoResumeDelay={3000}
          autoRampDuration={0.6}
        />
      </div>

      {/* Left Panel: Notes List */}
      <div className="relative z-10 w-64 bg-white/90 backdrop-blur-sm border-r border-gray-200 flex-shrink-0">
        <NotesList
          selectedNoteId={selectedNoteId}
          onNoteSelect={handleNoteSelect}
          onNoteCreated={handleNoteCreated}
          refreshTrigger={refreshTrigger}
        />
      </div>

      {/* Center Panel: Markdown Editor */}
      <div className="relative z-10 flex-1 bg-white/80 backdrop-blur-sm">
        <MarkdownEditor
          noteId={selectedNoteId}
          onNoteDeleted={handleNoteDeleted}
        />
      </div>

      {/* Right Panel: AI Chat */}
      <div className="relative z-10 w-96 bg-gray-50/90 backdrop-blur-sm border-l border-gray-200 flex-shrink-0">
        <AIChat onNoteSelect={handleNoteSelect} />
      </div>
    </div>
  )
}
