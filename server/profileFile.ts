import { createHash } from 'node:crypto'
import { crc32 } from 'node:zlib'
import { MaterialError } from '../shared/materials'
import type { SupplyInput } from '../shared/supply'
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

function dimensions(width: number, height: number) {
  return width > 0 && height > 0 && width * height <= 25_000_000
}

// Keep scans opaque, validate their file envelopes and never render on the server.
function png(bytes: Buffer) {
  if (bytes.length < 57 || bytes.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') return false
  if (!dimensions(bytes.readUInt32BE(16), bytes.readUInt32BE(20))) return false
  let pixels = false
  for (let i = 8; i <= bytes.length - 12;) {
    const size = bytes.readUInt32BE(i)
    const end = i + 8 + size
    if (end > bytes.length - 4 || crc32(bytes.subarray(i + 4, end)) !== bytes.readUInt32BE(end)) return false
    const type = bytes.toString('latin1', i + 4, i + 8)
    if (i === 8 && (type !== 'IHDR' || size !== 13)) return false
    if (type === 'IDAT' && size) pixels = true
    if (type === 'IEND') return pixels && !size && end + 4 === bytes.length
    i = end + 4
  }
  return false
}

function jpeg(bytes: Buffer) {
  if (bytes.length < 20 || bytes.readUInt16BE(0) !== 0xffd8 || bytes.readUInt16BE(bytes.length - 2) !== 0xffd9) return false
  let frame = false
  for (let i = 2; i < bytes.length - 5;) {
    if (bytes[i] !== 0xff) return false
    const marker = bytes[i + 1]
    const size = bytes.readUInt16BE(i + 2)
    if (size < 2 || i + 2 + size > bytes.length - 2) return false
    if ([0xc0, 0xc1, 0xc2].includes(marker)) {
      frame = size >= 11 && dimensions(bytes.readUInt16BE(i + 7), bytes.readUInt16BE(i + 5))
    }
    if (marker === 0xda) return frame && size >= 8 && i + 2 + size < bytes.length - 2
    i += 2 + size
  }
  return false
}

export function checkSupplyFile(file: NonNullable<SupplyInput['evidence']>) {
  const bytes = decode(file.data, '', 4 * 1024 * 1024)
  const validate = new Map([['application/pdf', pdfStructure], ['image/png', png], ['image/jpeg', jpeg]])
  const extensions = new Map([['application/pdf', /\.pdf$/i], ['image/png', /\.png$/i], ['image/jpeg', /\.jpe?g$/i]])
  if (!bytes || !extensions.get(file.type)?.test(file.name) || !validate.get(file.type)?.(bytes)) {
    throw new MaterialError('Choose a valid PDF, PNG or JPEG up to 4 MiB and 25 megapixels.', 400)
  }
  return createHash('sha256').update(bytes).digest('hex')
}
