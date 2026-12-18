export class ReaderError extends Error {}

export const maxPages = 10
export const maxPixels = 25_000_000
export const maxEdge = 2400

export function identify(data: Uint8Array) {
  if (new TextDecoder().decode(data.subarray(0, 1024)).trimStart().startsWith('%PDF-')) return 'pdf'
  if ([0xff, 0xd8, 0xff].every((b, i) => b === data[i])) return 'jpeg'
  if ([137, 80, 78, 71, 13, 10, 26, 10].every((b, i) => b === data[i])) return 'png'
  throw new ReaderError('Choose a PDF, PNG or JPEG file. Convert HEIC photos to JPEG first.')
}

export function checkSize(bytes: number) {
  if (!bytes) throw new ReaderError('This file is empty. Choose another document.')
  if (bytes > 12 * 1024 * 1024) throw new ReaderError('Choose a file up to 12 MB.')
}

export function checkText(text: string) {
  if (text.length > 100_000) throw new ReaderError('Too much text. Split the file into smaller documents.')
  if (!/[\p{L}\p{N}]/u.test(text)) throw new ReaderError('No text found. Try a clearer photo or enter the details manually.')
  return text.trim()
}
