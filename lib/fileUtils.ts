/**
 * Client-safe File Utilities
 *
 * Utility functions for file handling that can be used in both
 * client and server components.
 *
 * @module lib/fileUtils
 */

/**
 * Supported file types for text extraction
 */
export type SupportedFileType = 'pdf' | 'docx' | 'doc' | 'xlsx' | 'xls' | 'pptx' | 'ppt' | 'txt'

/**
 * Determine file type from filename
 */
export function getFileType(filename: string): SupportedFileType | null {
  const ext = filename.toLowerCase().split('.').pop()
  const supportedTypes: SupportedFileType[] = ['pdf', 'docx', 'doc', 'xlsx', 'xls', 'pptx', 'ppt', 'txt']

  if (ext && supportedTypes.includes(ext as SupportedFileType)) {
    return ext as SupportedFileType
  }

  return null
}

/**
 * Validate file size (max 10MB)
 */
export function validateFileSize(sizeInBytes: number): boolean {
  const MAX_SIZE = 10 * 1024 * 1024 // 10MB
  return sizeInBytes <= MAX_SIZE
}

/**
 * Get MIME type for file type
 */
export function getMimeType(fileType: SupportedFileType): string {
  const mimeTypes: Record<SupportedFileType, string> = {
    pdf: 'application/pdf',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    doc: 'application/msword',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    xls: 'application/vnd.ms-excel',
    pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    ppt: 'application/vnd.ms-powerpoint',
    txt: 'text/plain'
  }

  return mimeTypes[fileType] || 'application/octet-stream'
}

/**
 * Get file icon emoji based on file type
 */
export function getFileIcon(fileType: SupportedFileType | string): string {
  const icons: Record<SupportedFileType, string> = {
    pdf: '📄',
    docx: '📝',
    doc: '📝',
    xlsx: '📊',
    xls: '📊',
    pptx: '📽️',
    ppt: '📽️',
    txt: '📃'
  }

  return icons[fileType as SupportedFileType] || '📎'
}
