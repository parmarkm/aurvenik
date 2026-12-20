import { createCanvas, loadImage } from '@napi-rs/canvas'
import { StudioError, type StudioChange } from '../../../shared/studio'
import { checkSupplyFile } from '../../profileFile'

type Attachment = Extract<StudioChange, { action: 'attachEvidence' }>

function invalid(): never {
  throw new StudioError('Use JPEG, PNG, WebP or PDF up to 4 MiB. Photos may contain up to 25 megapixels.', 400)
}

function webp(bytes: Buffer) {
  if (bytes.length < 30 || bytes.toString('ascii', 0, 4) !== 'RIFF' || bytes.readUInt32LE(4) + 8 !== bytes.length ||
      bytes.toString('ascii', 8, 12) !== 'WEBP') invalid()
  switch (bytes.toString('ascii', 12, 16)) {
    case 'VP8 ':
      return (bytes.readUInt16LE(26) & 16383) * (bytes.readUInt16LE(28) & 16383)
    case 'VP8L':
      return (1 + (bytes.readUInt32LE(21) & 16383)) * (1 + ((bytes.readUInt32LE(21) >>> 14) & 16383))
    case 'VP8X':
      if (bytes[20] & 2) invalid()
      return (1 + bytes.readUIntLE(24, 3)) * (1 + bytes.readUIntLE(27, 3))
    default: invalid()
  }
}

function check({ data, type }: Attachment) {
  const bytes = Buffer.from(data, 'base64')
  if (bytes.length > 4 * 1024 * 1024 || data !== bytes.toString('base64')) invalid()
  if (type === 'image/webp') {
    if (webp(bytes) > 25_000_000) invalid()
  } else {
    const name = 'attachment.' + type.split('/')[1]
    checkSupplyFile({ type, name, data })
  }
  return bytes
}

async function derivative(bytes: Buffer, crop = 'full') {
  const source = await loadImage(bytes)
  const { width, height } = source
  if (!width || !height || width * height > 25_000_000) invalid()
  const square = Math.min(width, height)
  const scale = crop.startsWith('centre') ? 0.75 : 1
  const w = Math.max(1, Math.round(crop.startsWith('square') ? square : width * scale))
  const h = Math.max(1, Math.round(crop.startsWith('square') ? square : height * scale))
  const angle = Number(crop.match(/\d+$/)?.[0] ?? 0)
  const canvas = angle % 180 ? createCanvas(h, w) : createCanvas(w, h)
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.translate(canvas.width / 2, canvas.height / 2)
  ctx.rotate(angle * Math.PI / 180)
  ctx.drawImage(source, (width - w) / 2, (height - h) / 2, w, h, -w / 2, -h / 2, w, h)
  return (await canvas.encode('jpeg', 88)).toString('base64')
}

export async function validateEvidence(change: Attachment) {
  try {
    const bytes = check(change)
    if (change.type === 'application/pdf') {
      if (change.crop || change.angle || change.ruler) invalid()
      return
    }
    return await derivative(bytes, change.crop)
  } catch { invalid() }
}
