const MIME_MAP: Record<string, string> = {
  pdf: 'application/pdf',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  txt: 'text/plain',
  csv: 'text/csv',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xls: 'application/vnd.ms-excel',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  zip: 'application/zip',
}

export function attachmentMime(fileName: string): string {
  const ext = fileName.split('.').pop()?.toLowerCase() ?? ''
  return MIME_MAP[ext] ?? 'application/octet-stream'
}

export function isImageAttachment(fileName: string): boolean {
  return attachmentMime(fileName).startsWith('image/')
}

export function attachmentDataUrl(base64: string, fileName: string): string {
  return `data:${attachmentMime(fileName)};base64,${base64}`
}

export function downloadAttachment(base64: string, fileName: string): void {
  const link = document.createElement('a')
  link.href = attachmentDataUrl(base64, fileName)
  link.download = fileName
  link.click()
}
