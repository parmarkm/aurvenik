import { crc32, inflateSync } from 'node:zlib'

export const maxLogoBytes = 512 * 1024
const signature = Buffer.from('89504e470d0a1a0a', 'hex')
const channels = new Map([[0, 1], [2, 3], [4, 2], [6, 4]])

type Chunk = { type: string; data: Buffer; next: number }
type Dimensions = { stride: number; height: number }

function chunkAt(bytes: Buffer, start: number): Chunk | undefined {
  if (start + 12 > bytes.length) return
  const end = start + 8 + bytes.readUInt32BE(start)
  if (end + 4 > bytes.length) return
  if (crc32(bytes.subarray(start + 4, end)) !== bytes.readUInt32BE(end)) return
  return {
    type: bytes.toString('latin1', start + 4, start + 8),
    data: bytes.subarray(start + 8, end),
    next: end + 4,
  }
}

// The editor redraws uploads on a canvas. Accept only its non-interlaced,
// 8-bit RGB or grayscale output, with or without an alpha channel.
function dimensions({ type, data }: Chunk): Dimensions | undefined {
  if (type !== 'IHDR' || data.length !== 13) return
  const width = data.readUInt32BE(0)
  const height = data.readUInt32BE(4)
  if (!width || !height || width > 1024 || height > 1024) return
  const count = channels.get(data[9])
  if (!count || data[8] !== 8 || data[10] || data[11] || data[12]) return
  return { stride: 1 + width * count, height }
}

// Limit optional chunks to fixed-size colour and pixel density information.
// Animation, text, embedded profiles and additional compressed streams are unnecessary.
function metadata({ type, data }: Chunk) {
  switch (type) {
    case 'sRGB': return data.length === 1 && data[0] <= 3
    case 'pHYs': return data.length === 9 && data[8] <= 1
    case 'gAMA': return data.length === 4 && data.readUInt32BE() > 0
    case 'cHRM': return data.length === 32
    default: return false
  }
}

function validRows(compressed: Buffer, { stride, height }: Dimensions) {
  const size = stride * height
  try {
    // Node's info option returns the input byte count alongside the output.
    const result = inflateSync(compressed, { maxOutputLength: size, info: true }) as unknown as {
      engine: { bytesWritten: number }; buffer: Buffer
    }
    if (result.buffer.length !== size || result.engine.bytesWritten !== compressed.length) return false
    for (let offset = 0; offset < size; offset += stride) {
      if (result.buffer[offset] > 4) return false
    }
    return true
  } catch {
    return false
  }
}

export function validLogo(bytes: Buffer) {
  if (bytes.length > maxLogoBytes || !bytes.subarray(0, 8).equals(signature)) return false
  const header = chunkAt(bytes, 8)
  const size = header && dimensions(header)
  if (!header || !size) return false
  const seen = new Set<string>()
  const parts: Buffer[] = []
  let cursor = header.next
  while (cursor < bytes.length) {
    const chunk = chunkAt(bytes, cursor)
    if (!chunk) return false
    cursor = chunk.next
    if (chunk.type === 'IEND') {
      return !chunk.data.length && cursor === bytes.length && validRows(Buffer.concat(parts), size)
    }
    if (chunk.type === 'IDAT') parts.push(chunk.data)
    else {
      if (parts.length || seen.has(chunk.type) || !metadata(chunk)) return false
      seen.add(chunk.type)
    }
  }
  return false
}
