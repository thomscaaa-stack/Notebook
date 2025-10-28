/**
 * OpenAI Client Configuration
 *
 * Handles all OpenAI API interactions:
 * - Text embeddings for vector search
 * - GPT-4 chat completions for AI responses
 *
 * @module lib/openai
 */

import OpenAI from 'openai'

// Validate API key (server-side only)
if (!process.env.OPENAI_API_KEY) {
  throw new Error('Missing env variable: OPENAI_API_KEY')
}

/**
 * OpenAI client instance
 *
 * IMPORTANT: Only use in API routes (server-side).
 * Never expose this client to the browser.
 */
export const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
})

/**
 * Model configurations
 *
 * Centralized model names for easy updates
 */
export const MODELS = {
  /** Embedding model: 1536 dimensions, $0.0001 per 1K tokens */
  EMBEDDING: 'text-embedding-ada-002',

  /** Chat model: Best quality, ~$0.03 per 1K tokens */
  CHAT: 'gpt-4-turbo-preview',

  /** Alternative: Faster/cheaper, use if GPT-4 is too slow */
  CHAT_FALLBACK: 'gpt-3.5-turbo',
} as const

/**
 * Generate text embedding
 *
 * Converts text into a 1536-dimensional vector for semantic search.
 *
 * @param text - Text to embed (max 8191 tokens)
 * @returns Vector array of 1536 numbers
 *
 * @example
 * const embedding = await generateEmbedding("Hello world")
 * // => [0.123, -0.456, ...]
 */
export async function generateEmbedding(text: string): Promise<number[]> {
  try {
    const response = await openai.embeddings.create({
      model: MODELS.EMBEDDING,
      input: text,
    })

    return response.data[0].embedding
  } catch (error) {
    console.error('Error generating embedding:', error)
    throw new Error('Failed to generate embedding')
  }
}

/**
 * Message type for chat completions
 */
export interface ChatMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

/**
 * Generate chat completion
 *
 * Sends messages to GPT-4 and returns the response.
 *
 * @param messages - Conversation history
 * @param temperature - Randomness (0=focused, 1=creative)
 * @param maxTokens - Max response length
 * @returns Assistant's response text
 *
 * @example
 * const response = await generateChatCompletion([
 *   { role: 'user', content: 'What is AI?' }
 * ])
 */
export async function generateChatCompletion(
  messages: ChatMessage[],
  temperature: number = 0.7,
  maxTokens: number = 1000
): Promise<string> {
  try {
    const response = await openai.chat.completions.create({
      model: MODELS.CHAT,
      messages,
      temperature,
      max_tokens: maxTokens,
    })

    return response.choices[0]?.message?.content || ''
  } catch (error) {
    console.error('Error generating chat completion:', error)
    throw new Error('Failed to generate response')
  }
}

/**
 * Batch generate embeddings
 *
 * More efficient than calling generateEmbedding multiple times.
 * Use for processing multiple chunks at once.
 *
 * @param texts - Array of texts to embed
 * @returns Array of embedding vectors
 *
 * @example
 * const embeddings = await batchGenerateEmbeddings([
 *   "chunk 1",
 *   "chunk 2",
 *   "chunk 3"
 * ])
 */
export async function batchGenerateEmbeddings(
  texts: string[]
): Promise<number[][]> {
  try {
    const response = await openai.embeddings.create({
      model: MODELS.EMBEDDING,
      input: texts,
    })

    // Sort by index to maintain order
    return response.data
      .sort((a, b) => a.index - b.index)
      .map((item) => item.embedding)
  } catch (error) {
    console.error('Error batch generating embeddings:', error)
    throw new Error('Failed to generate embeddings')
  }
}
