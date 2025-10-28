/**
 * AI Chat API - RAG Pipeline
 *
 * POST /api/chat - Send message and get AI response with sources
 *
 * Implements Retrieval-Augmented Generation (RAG):
 * 1. Embed user's question
 * 2. Search for relevant note chunks (vector similarity)
 * 3. Format context with note metadata
 * 4. Generate response with GPT-4
 * 5. Parse and return source citations
 *
 * @module api/chat
 */

import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'
import { generateEmbedding, generateChatCompletion, type ChatMessage } from '@/lib/openai'

/**
 * Source citation from AI response
 */
interface Source {
  noteId: string
  noteTitle: string
  snippet: string
  similarity?: number
}

/**
 * Retrieved chunk with metadata
 */
interface RetrievedChunk {
  note_id: string
  note_title: string
  chunk_text: string
  similarity: number
}

/**
 * POST /api/chat
 *
 * Sends a message to AI and receives response with source citations.
 *
 * Request body:
 * {
 *   message: string (required) - User's question
 *   conversationHistory?: Array<{role, content}> - Previous messages
 *   topK?: number - Number of chunks to retrieve (default: 5)
 * }
 *
 * Response:
 * {
 *   response: string - AI's answer
 *   sources: Array<{noteId, noteTitle, snippet}> - Source citations
 * }
 *
 * @example
 * fetch('/api/chat', {
 *   method: 'POST',
 *   headers: { 'Content-Type': 'application/json' },
 *   body: JSON.stringify({
 *     message: 'What did I write about machine learning?',
 *     conversationHistory: []
 *   })
 * })
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { message, conversationHistory = [], topK = 5 } = body

    // Validation
    if (!message || typeof message !== 'string' || message.trim().length === 0) {
      return NextResponse.json(
        { error: 'Message is required' },
        { status: 400 }
      )
    }

    if (!Array.isArray(conversationHistory)) {
      return NextResponse.json(
        { error: 'conversationHistory must be an array' },
        { status: 400 }
      )
    }

    console.log(`🔍 Processing chat message: "${message.substring(0, 50)}..."`)

    // Step 1: Generate embedding for user's question
    const questionEmbedding = await generateEmbedding(message)
    console.log('✅ Generated question embedding')

    // Step 2: Vector similarity search using pgvector
    const relevantChunks = await searchSimilarChunks(questionEmbedding, topK)
    console.log(`✅ Found ${relevantChunks.length} relevant chunks`)

    // If no relevant content found
    if (relevantChunks.length === 0) {
      return NextResponse.json({
        response: "I couldn't find any relevant information in your notes to answer that question. Try creating some notes first!",
        sources: [],
      })
    }

    // Step 3: Format context for GPT-4
    const context = formatContext(relevantChunks)
    console.log(`✅ Formatted context (${context.length} chars)`)

    // Step 4: Build messages for GPT-4
    const messages: ChatMessage[] = [
      {
        role: 'system',
        content: buildSystemPrompt(),
      },
      {
        role: 'user',
        content: `Context from notes:\n\n${context}\n\n---\n\nUser question: ${message}`,
      },
    ]

    // Add conversation history if provided
    if (conversationHistory.length > 0) {
      // Insert history before the current question
      messages.splice(1, 0, ...conversationHistory)
    }

    // Step 5: Generate response with GPT-4
    console.log('🤖 Calling GPT-4...')
    const response = await generateChatCompletion(messages)
    console.log('✅ Received GPT-4 response')

    // Step 6: Extract sources from retrieved chunks
    const sources = extractSources(relevantChunks)

    return NextResponse.json({
      response,
      sources,
    })
  } catch (error) {
    console.error('Error in chat API:', error)

    // Provide specific error messages
    if (error instanceof Error) {
      if (error.message.includes('API key')) {
        return NextResponse.json(
          { error: 'OpenAI API key is invalid or missing' },
          { status: 500 }
        )
      }
      if (error.message.includes('quota')) {
        return NextResponse.json(
          { error: 'OpenAI API quota exceeded' },
          { status: 429 }
        )
      }
    }

    return NextResponse.json(
      { error: 'Failed to generate response' },
      { status: 500 }
    )
  }
}

/**
 * Search for similar chunks using pgvector
 *
 * Uses cosine similarity to find the most relevant note chunks.
 *
 * @param embedding - Query embedding vector
 * @param topK - Number of results to return
 * @returns Array of relevant chunks with metadata
 */
async function searchSimilarChunks(
  embedding: number[],
  topK: number
): Promise<RetrievedChunk[]> {
  // Convert embedding array to pgvector format (string representation)
  const embeddingStr = `[${embedding.join(',')}]`

  // Query using pgvector's cosine distance operator (<=>)
  // Note: <=> returns distance (lower is better), so we order ascending
  const { data, error } = await supabase.rpc('search_similar_chunks', {
    query_embedding: embeddingStr,
    match_count: topK,
  })

  // If RPC function doesn't exist, fall back to direct query
  if (error && error.message.includes('function') && error.message.includes('does not exist')) {
    console.log('RPC function not found, using direct query')
    return await searchSimilarChunksDirect(embedding, topK)
  }

  if (error) {
    console.error('Error searching similar chunks:', error)
    throw new Error('Vector search failed')
  }

  return data || []
}

/**
 * Direct vector search (fallback if RPC not available)
 */
async function searchSimilarChunksDirect(
  embedding: number[],
  topK: number
): Promise<RetrievedChunk[]> {
  const embeddingStr = `[${embedding.join(',')}]`

  // Join with notes table to get note titles
  const { data, error } = await supabase
    .from('note_embeddings')
    .select(`
      note_id,
      chunk_text,
      embedding,
      notes!inner(title)
    `)
    .limit(topK)

  if (error) {
    console.error('Error in direct vector search:', error)
    throw new Error('Vector search failed')
  }

  // Manual similarity calculation (since we can't ORDER BY vector distance in select)
  // This is less efficient but works without RPC
  const results = (data || []).map((row: any) => ({
    note_id: row.note_id,
    note_title: row.notes.title,
    chunk_text: row.chunk_text,
    similarity: cosineSimilarity(embedding, row.embedding),
  }))

  // Sort by similarity (descending)
  results.sort((a, b) => b.similarity - a.similarity)

  return results.slice(0, topK)
}

/**
 * Calculate cosine similarity between two vectors
 */
function cosineSimilarity(a: number[], b: number[]): number {
  const dotProduct = a.reduce((sum, val, i) => sum + val * b[i], 0)
  const magA = Math.sqrt(a.reduce((sum, val) => sum + val * val, 0))
  const magB = Math.sqrt(b.reduce((sum, val) => sum + val * val, 0))
  return dotProduct / (magA * magB)
}

/**
 * Format retrieved chunks into context string
 *
 * @param chunks - Retrieved chunks with metadata
 * @returns Formatted context string
 */
function formatContext(chunks: RetrievedChunk[]): string {
  // Group chunks by note to avoid repetition
  const noteGroups = new Map<string, RetrievedChunk[]>()

  for (const chunk of chunks) {
    if (!noteGroups.has(chunk.note_id)) {
      noteGroups.set(chunk.note_id, [])
    }
    noteGroups.get(chunk.note_id)!.push(chunk)
  }

  // Format each note's chunks
  const formatted = Array.from(noteGroups.entries()).map(([noteId, chunks]) => {
    const noteTitle = chunks[0].note_title
    const chunkTexts = chunks.map((c) => c.chunk_text).join('\n\n')

    return `[Note: "${noteTitle}"]\n${chunkTexts}`
  })

  return formatted.join('\n\n---\n\n')
}

/**
 * Build system prompt for GPT-4
 *
 * Instructs the model on how to use the provided context.
 */
function buildSystemPrompt(): string {
  return `You are a helpful AI assistant with access to the user's notes.

Your job is to answer questions based on the provided context from their notes.

Guidelines:
- Always cite your sources using the format [Note: "Title"]
- If the context doesn't contain relevant information, say so honestly
- Be concise but thorough
- If you reference multiple notes, cite each one
- Don't make up information not present in the context

Example citation: "According to your notes on machine learning [Note: "ML Basics"], ..."
`
}

/**
 * Extract source citations from retrieved chunks
 *
 * @param chunks - Retrieved chunks
 * @returns Array of unique sources
 */
function extractSources(chunks: RetrievedChunk[]): Source[] {
  // Deduplicate by note_id
  const seen = new Set<string>()
  const sources: Source[] = []

  for (const chunk of chunks) {
    if (!seen.has(chunk.note_id)) {
      seen.add(chunk.note_id)
      sources.push({
        noteId: chunk.note_id,
        noteTitle: chunk.note_title,
        snippet: truncateText(chunk.chunk_text, 150),
        similarity: chunk.similarity,
      })
    }
  }

  return sources
}

/**
 * Truncate text to specified length
 */
function truncateText(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text
  return text.substring(0, maxLength) + '...'
}
