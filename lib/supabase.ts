/**
 * Supabase Client Configuration
 *
 * Creates a singleton instance of the Supabase client for database operations.
 * Uses environment variables for configuration.
 *
 * @module lib/supabase
 */

import { createClient } from '@supabase/supabase-js'

// Validate environment variables
if (!process.env.NEXT_PUBLIC_SUPABASE_URL) {
  throw new Error('Missing env variable: NEXT_PUBLIC_SUPABASE_URL')
}

if (!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
  throw new Error('Missing env variable: NEXT_PUBLIC_SUPABASE_ANON_KEY')
}

/**
 * Supabase client instance
 *
 * This client can be used in both client and server components.
 * Currently configured with anonymous key (no auth).
 *
 * TODO: Add Row Level Security (RLS) policies when auth is implemented
 */
export const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  {
    auth: {
      persistSession: false, // No auth for MVP
    },
  }
)

/**
 * Database types based on schema
 *
 * These types match the Supabase database schema.
 * Update when schema changes.
 */
export interface Note {
  id: string
  title: string
  content: string
  tags: string[]
  created_at: string
  updated_at: string
}

export interface NoteEmbedding {
  id: string
  note_id: string
  chunk_text: string
  chunk_index: number
  embedding: number[] // Vector represented as array
  created_at: string
}

/**
 * Type-safe Supabase client
 *
 * Provides autocomplete and type checking for database operations
 */
export type SupabaseClient = typeof supabase
