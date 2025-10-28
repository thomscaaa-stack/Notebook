/**
 * Text Extraction Utilities
 *
 * Extracts text content from various file formats:
 * - PDF (.pdf)
 * - Word (.docx, .doc)
 * - Excel (.xlsx, .xls)
 * - PowerPoint (.pptx, .ppt)
 * - Text (.txt)
 *
 * @module lib/textExtraction
 */

/**
 * SERVER-ONLY MODULE
 * Do not import this in client components!
 * Use lib/fileUtils.ts for client-safe utilities.
 */

// Note: pdf-parse is imported dynamically to avoid issues with Next.js
// It only works in Node.js environment (server-side)
import mammoth from 'mammoth'
import * as XLSX from 'xlsx'
import type { SupportedFileType } from './fileUtils'

export type { SupportedFileType } from './fileUtils'

/**
 * Result of text extraction
 */
export interface ExtractionResult {
  success: boolean
  text: string
  pageCount?: number
  error?: string
  status: 'success' | 'failed' | 'partial'
}

// Re-export utilities from fileUtils for backward compatibility
export { getFileType, validateFileSize, getMimeType, getFileIcon } from './fileUtils'

/**
 * Extract text from PDF file
 */
async function extractFromPDF(buffer: Buffer): Promise<ExtractionResult> {
  try {
    // Dynamic import to avoid Next.js build issues
    const pdfParse = (await import('pdf-parse')).default
    const data = await pdfParse(buffer)

    return {
      success: true,
      text: data.text.trim(),
      pageCount: data.numpages,
      status: data.text.trim().length > 0 ? 'success' : 'partial'
    }
  } catch (error) {
    console.error('PDF extraction error:', error)
    return {
      success: false,
      text: '',
      error: error instanceof Error ? error.message : 'Unknown error',
      status: 'failed'
    }
  }
}

/**
 * Extract text from Word document (.docx)
 */
async function extractFromWord(buffer: Buffer): Promise<ExtractionResult> {
  try {
    const result = await mammoth.extractRawText({ buffer })

    return {
      success: true,
      text: result.value.trim(),
      status: result.value.trim().length > 0 ? 'success' : 'partial'
    }
  } catch (error) {
    console.error('Word extraction error:', error)
    return {
      success: false,
      text: '',
      error: error instanceof Error ? error.message : 'Unknown error',
      status: 'failed'
    }
  }
}

/**
 * Extract text from Excel spreadsheet (.xlsx, .xls)
 */
async function extractFromExcel(buffer: Buffer): Promise<ExtractionResult> {
  try {
    const workbook = XLSX.read(buffer, { type: 'buffer' })
    const textParts: string[] = []

    // Extract text from all sheets
    workbook.SheetNames.forEach((sheetName) => {
      const worksheet = workbook.Sheets[sheetName]

      // Add sheet name as header
      textParts.push(`\n=== ${sheetName} ===\n`)

      // Convert sheet to text
      const sheetText = XLSX.utils.sheet_to_txt(worksheet)
      textParts.push(sheetText)
    })

    const text = textParts.join('\n').trim()

    return {
      success: true,
      text,
      status: text.length > 0 ? 'success' : 'partial'
    }
  } catch (error) {
    console.error('Excel extraction error:', error)
    return {
      success: false,
      text: '',
      error: error instanceof Error ? error.message : 'Unknown error',
      status: 'failed'
    }
  }
}

/**
 * Extract text from PowerPoint (.pptx)
 * Note: This is a basic implementation that extracts text from XML
 * For better extraction, consider using a dedicated library
 */
async function extractFromPowerPoint(buffer: Buffer): Promise<ExtractionResult> {
  try {
    // PowerPoint files are ZIP archives containing XML files
    // We'll try to extract text by reading the XML directly
    const JSZip = (await import('jszip')).default
    const zip = await JSZip.loadAsync(buffer)
    const textParts: string[] = []

    // Extract text from slide files
    const slideFiles = Object.keys(zip.files).filter(name =>
      name.startsWith('ppt/slides/slide') && name.endsWith('.xml')
    )

    for (const slideFile of slideFiles) {
      const content = await zip.files[slideFile].async('text')

      // Extract text between XML tags using regex
      // This is a simplified approach - for production, use proper XML parsing
      const textMatches = content.match(/<a:t>([^<]*)<\/a:t>/g)
      if (textMatches) {
        const slideText = textMatches
          .map(match => match.replace(/<\/?a:t>/g, ''))
          .join(' ')
        textParts.push(slideText)
      }
    }

    const text = textParts.join('\n\n').trim()

    return {
      success: true,
      text,
      status: text.length > 0 ? 'success' : 'partial'
    }
  } catch (error) {
    console.error('PowerPoint extraction error:', error)
    return {
      success: false,
      text: '',
      error: error instanceof Error ? error.message : 'Unknown error',
      status: 'failed'
    }
  }
}

/**
 * Extract text from plain text file
 */
async function extractFromText(buffer: Buffer): Promise<ExtractionResult> {
  try {
    const text = buffer.toString('utf-8').trim()

    return {
      success: true,
      text,
      status: 'success'
    }
  } catch (error) {
    console.error('Text extraction error:', error)
    return {
      success: false,
      text: '',
      error: error instanceof Error ? error.message : 'Unknown error',
      status: 'failed'
    }
  }
}

/**
 * Main extraction function - routes to appropriate extractor based on file type
 */
export async function extractTextFromFile(
  buffer: Buffer,
  fileType: SupportedFileType
): Promise<ExtractionResult> {
  switch (fileType) {
    case 'pdf':
      return extractFromPDF(buffer)

    case 'docx':
    case 'doc':
      return extractFromWord(buffer)

    case 'xlsx':
    case 'xls':
      return extractFromExcel(buffer)

    case 'pptx':
    case 'ppt':
      return extractFromPowerPoint(buffer)

    case 'txt':
      return extractFromText(buffer)

    default:
      return {
        success: false,
        text: '',
        error: `Unsupported file type: ${fileType}`,
        status: 'failed'
      }
  }
}

