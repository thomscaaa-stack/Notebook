/**
 * Test Extraction Endpoint
 *
 * Test endpoint for verifying text extraction from uploaded files.
 * Accepts a file upload and returns the extracted text without saving to database.
 *
 * Usage:
 * POST /api/test-extract
 * Body: FormData with 'file' field
 *
 * @module app/api/test-extract/route
 */

import { NextRequest, NextResponse } from 'next/server'
import { extractTextFromFile, getFileType, validateFileSize } from '@/lib/textExtraction'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * POST /api/test-extract
 *
 * Test text extraction from a file without saving to database
 */
export async function POST(request: NextRequest) {
  try {
    // Parse multipart form data
    const formData = await request.formData()
    const file = formData.get('file') as File | null

    if (!file) {
      return NextResponse.json(
        { error: 'No file provided' },
        { status: 400 }
      )
    }

    console.log('📁 Testing extraction for file:', file.name, 'Size:', file.size, 'bytes')

    // Validate file size (10MB max)
    if (!validateFileSize(file.size)) {
      return NextResponse.json(
        { error: 'File size exceeds 10MB limit' },
        { status: 400 }
      )
    }

    // Get file type from extension
    const fileType = getFileType(file.name)
    if (!fileType) {
      return NextResponse.json(
        {
          error: 'Unsupported file type',
          supportedTypes: ['pdf', 'docx', 'doc', 'xlsx', 'xls', 'pptx', 'ppt', 'txt']
        },
        { status: 400 }
      )
    }

    // Convert file to buffer
    const arrayBuffer = await file.arrayBuffer()
    const buffer = Buffer.from(arrayBuffer)

    console.log('🔍 Extracting text from', fileType, 'file...')

    // Extract text
    const extractionResult = await extractTextFromFile(buffer, fileType)

    console.log('✅ Extraction result:', {
      success: extractionResult.success,
      status: extractionResult.status,
      textLength: extractionResult.text.length,
      pageCount: extractionResult.pageCount
    })

    // Return extraction result
    return NextResponse.json({
      success: extractionResult.success,
      filename: file.name,
      fileType,
      fileSize: file.size,
      extractedText: extractionResult.text,
      extractedTextLength: extractionResult.text.length,
      pageCount: extractionResult.pageCount,
      status: extractionResult.status,
      error: extractionResult.error,
      preview: extractionResult.text.substring(0, 500) + (extractionResult.text.length > 500 ? '...' : '')
    })
  } catch (error) {
    console.error('Error in test-extract endpoint:', error)
    return NextResponse.json(
      {
        error: 'Failed to process file',
        details: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    )
  }
}
