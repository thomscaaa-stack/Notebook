/**
 * Text Chunking Utilities
 *
 * Splits long text into smaller chunks for embedding generation.
 * Preserves context by using overlapping windows.
 *
 * @module lib/chunking
 */

/**
 * Chunk configuration
 */
export const CHUNK_CONFIG = {
  /** Target chunk size in characters */
  SIZE: 800,

  /** Overlap between chunks to preserve context */
  OVERLAP: 200,

  /** Minimum chunk size (discard smaller chunks) */
  MIN_SIZE: 100,
} as const

/**
 * Represents a chunk of text with metadata
 */
export interface TextChunk {
  text: string
  index: number
  startPos: number
  endPos: number
}

/**
 * Split text into overlapping chunks
 *
 * Strategy:
 * 1. Split on sentence boundaries (., !, ?)
 * 2. Group sentences into chunks of ~800 chars
 * 3. Add 200 char overlap between chunks
 * 4. Preserve paragraph breaks where possible
 *
 * @param text - Text to chunk (e.g., note content)
 * @param chunkSize - Target size in characters
 * @param overlap - Overlap size in characters
 * @returns Array of chunks with metadata
 *
 * @example
 * const chunks = chunkText("Long text here...", 800, 200)
 * // => [
 * //   { text: "First chunk...", index: 0, startPos: 0, endPos: 800 },
 * //   { text: "Second chunk...", index: 1, startPos: 600, endPos: 1400 }
 * // ]
 */
export function chunkText(
  text: string,
  chunkSize: number = CHUNK_CONFIG.SIZE,
  overlap: number = CHUNK_CONFIG.OVERLAP
): TextChunk[] {
  // Handle empty or very short text
  if (!text || text.trim().length < CHUNK_CONFIG.MIN_SIZE) {
    return text.trim()
      ? [{ text: text.trim(), index: 0, startPos: 0, endPos: text.length }]
      : []
  }

  const chunks: TextChunk[] = []
  let startPos = 0
  let chunkIndex = 0

  while (startPos < text.length) {
    // Calculate end position
    let endPos = startPos + chunkSize

    // If this is the last chunk, take everything
    if (endPos >= text.length) {
      const finalText = text.slice(startPos).trim()
      if (finalText.length >= CHUNK_CONFIG.MIN_SIZE) {
        chunks.push({
          text: finalText,
          index: chunkIndex,
          startPos,
          endPos: text.length,
        })
      }
      break
    }

    // Find sentence boundary near target end position
    endPos = findSentenceBoundary(text, endPos)

    // Extract chunk text
    const chunkText = text.slice(startPos, endPos).trim()

    // Only add if chunk meets minimum size
    if (chunkText.length >= CHUNK_CONFIG.MIN_SIZE) {
      chunks.push({
        text: chunkText,
        index: chunkIndex,
        startPos,
        endPos,
      })
      chunkIndex++
    }

    // Move start position forward (with overlap)
    startPos = endPos - overlap
  }

  return chunks
}

/**
 * Find the nearest sentence boundary
 *
 * Looks for sentence-ending punctuation (., !, ?) near the target position.
 * Falls back to word boundaries if no sentence boundary found.
 *
 * @param text - Full text
 * @param targetPos - Desired end position
 * @returns Adjusted position at sentence boundary
 */
function findSentenceBoundary(text: string, targetPos: number): number {
  // Search window: ±100 chars from target
  const searchStart = Math.max(0, targetPos - 100)
  const searchEnd = Math.min(text.length, targetPos + 100)
  const searchText = text.slice(searchStart, searchEnd)

  // Sentence-ending punctuation
  const sentenceEnders = /[.!?]\s/g
  const matches = Array.from(searchText.matchAll(sentenceEnders))

  if (matches.length === 0) {
    // No sentence boundary found, try word boundary
    return findWordBoundary(text, targetPos)
  }

  // Find closest match to target position
  const targetOffset = targetPos - searchStart
  let closestMatch = matches[0]
  let closestDistance = Math.abs(closestMatch.index! - targetOffset)

  for (const match of matches) {
    const distance = Math.abs(match.index! - targetOffset)
    if (distance < closestDistance) {
      closestDistance = distance
      closestMatch = match
    }
  }

  // Return position after the punctuation and space
  return searchStart + closestMatch.index! + closestMatch[0].length
}

/**
 * Find the nearest word boundary
 *
 * Fallback when no sentence boundary is found.
 * Ensures we don't split words in half.
 *
 * @param text - Full text
 * @param targetPos - Desired end position
 * @returns Adjusted position at word boundary
 */
function findWordBoundary(text: string, targetPos: number): number {
  // Search backward for whitespace
  for (let i = targetPos; i >= Math.max(0, targetPos - 50); i--) {
    if (/\s/.test(text[i])) {
      return i
    }
  }

  // If no whitespace found, search forward
  for (let i = targetPos; i < Math.min(text.length, targetPos + 50); i++) {
    if (/\s/.test(text[i])) {
      return i
    }
  }

  // Last resort: use target position as-is
  return targetPos
}

/**
 * Estimate token count
 *
 * Rough approximation: 1 token ≈ 4 characters for English text.
 * Used for cost estimation and API limits.
 *
 * @param text - Text to estimate
 * @returns Approximate token count
 *
 * @example
 * estimateTokens("Hello world") // => ~3
 */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4)
}

/**
 * Calculate chunking statistics
 *
 * Useful for debugging and optimization.
 *
 * @param chunks - Array of chunks
 * @returns Statistics object
 */
export function getChunkStats(chunks: TextChunk[]) {
  const sizes = chunks.map((c) => c.text.length)
  const tokens = chunks.map((c) => estimateTokens(c.text))

  return {
    count: chunks.length,
    avgSize: Math.round(sizes.reduce((a, b) => a + b, 0) / chunks.length),
    minSize: Math.min(...sizes),
    maxSize: Math.max(...sizes),
    totalTokens: tokens.reduce((a, b) => a + b, 0),
    estimatedCost: (tokens.reduce((a, b) => a + b, 0) / 1000) * 0.0001, // $0.0001 per 1K tokens
  }
}
