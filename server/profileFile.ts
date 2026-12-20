import { pdfLimit, pdfStart, pngStart } from '../shared/profile/documents'
import { maxLogoBytes, validLogo } from './logo-png'
import { CompanyError } from '../shared/company'

// Check the PDF envelope and cross-reference offset. The server never renders the file.
function pdfStructure(bytes: Buffer) {
  if (!/^%PDF-(?:1\.[0-7]|2\.0)[\r\n]/.test(bytes.toString('latin1', 0, 10))) return false
  const tail = bytes.subarray(-1024).toString('latin1')
  const match = /startxref\s+(\d{1,10})\s+%%EOF\s*$/.exec(tail)
  if (!match) return false
  const offset = Number(match[1])
  if (offset < 9 || offset >= bytes.length - (tail.length - match.index)) return false
  const table = bytes.toString('latin1', offset, offset + 512)
  return /^xref\s+\d+\s+\d+\s/.test(table) || /^\d+\s+\d+\s+obj\b/.test(table) && /\/Type\s*\/XRef\b/.test(table)
}

function decode(file: string, prefix: string, limit: number) {
  if (!file.startsWith(prefix) || file.length > prefix.length + 4 * Math.ceil(limit / 3)) return
  const encoded = file.slice(prefix.length)
  const data = Buffer.from(encoded, 'base64')
  if (data.length <= limit && data.toString('base64') === encoded) return data
}

export function profileFile(file: string) {
  const image = decode(file, pngStart, maxLogoBytes)
  if (image && validLogo(image)) return { mime: 'image/png', data: image }
  const document = decode(file, pdfStart, pdfLimit)
  if (document && pdfStructure(document)) return { mime: 'application/pdf', data: document }
  throw new CompanyError('Choose a valid company file in the required format and size.', 400)
}
