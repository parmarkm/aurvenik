import type { PDFDocumentProxy } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { JpegImage, setVerbosityLevel } from 'pdfjs-dist/image_decoders/pdf.image_decoders.mjs'
import type { FileData, Picture } from './schema'
import { check, digest } from './validation'

export type Asset = { digest: string, mimeType: 'image/jpeg' | 'application/pdf', bytes: Buffer }
type Widgets = Map<number, Set<string>>

function decode(data: Picture | FileData['reference']['pdf'], path: string): Asset {
  const bytes = Buffer.from(data.base64, 'base64')
  check(bytes.length && bytes.toString('base64') === data.base64 && digest(bytes) === data.sha256,
    path, 'Restore the original asset and check the base64 bytes and SHA-256 digest.')
  return { digest: data.sha256, mimeType: data.mimeType, bytes }
}

// Check the actual size before allowing the decoder to allocate pixel buffers.
function frame(bytes: Buffer, meta: Picture) {
  if (bytes.length < 20 || bytes.readUInt16BE() !== 0xffd8 || bytes.readUInt16BE(bytes.length - 2) !== 0xffd9) return false
  let seen = false
  for (let i = 2; i < bytes.length - 5;) {
    const marker = bytes[i + 1]
    const size = bytes.readUInt16BE(i + 2)
    if (bytes[i] !== 0xff || size < 2 || i + 2 + size > bytes.length - 2) return false
    if ([0xc0, 0xc1, 0xc2].includes(marker)) {
      if (seen || size < 11 || bytes.readUInt16BE(i + 7) !== meta.width || bytes.readUInt16BE(i + 5) !== meta.height) {
        return false
      }
      seen = true
    }
    if (marker === 0xda) return seen && size >= 8 && i + 2 + size < bytes.length - 2
    i += size + 2
  }
  return false
}

function pixels(bytes: Buffer, meta: Picture) {
  try {
    setVerbosityLevel(0)
    const image = new JpegImage()
    image.parse(bytes)
    const { width, height } = image
    return width === meta.width && height === meta.height &&
      image.getData({ width, height, forceRGB: true }).length === width * height * 3
  } catch {
    return false
  }
}

export function picture(meta: Picture, path: string) {
  const asset = decode(meta, path)
  const [left, top, right, bottom] = meta.sourceBoxPt
  check(right > left && bottom > top, path + '.sourceBoxPt', 'Check the source crop.')
  check(meta.width * meta.height <= 25_000_000 && frame(asset.bytes, meta) && pixels(asset.bytes, meta),
    path, 'Supply a valid JPEG up to 25 megapixels with matching dimensions.')
  return asset
}

async function blankFields(doc: PDFDocumentProxy, file: FileData, widgets: Widgets) {
  check(doc.numPages === file.reference.pages.length, 'reference.pdf', 'Match the number of PDF pages.')
  check(!await doc.hasJSActions(), 'reference.pdf', 'Remove scripts from the PDF.')
  for (const { page, pdfPage } of file.reference.pages) {
    const sheet = await doc.getPage(pdfPage)
    const fields = new Set(widgets.get(page))
    const path = `reference.pdf page ${pdfPage} (original ${page})`
    const annotations = await sheet.getAnnotations()
    for (const item of annotations) {
      if (item.fieldName) {
        check(fields.delete(item.fieldName) && !item.fieldValue, path, 'Use the original blank worksheet fields.')
      }
    }
    check(!fields.size, path, 'Match the worksheet field names and page map to the PDF.')
    sheet.cleanup()
  }
}

async function inspectPdf(bytes: Buffer, file: FileData, widgets: Widgets) {
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs')
  const task = getDocument({
    data: Uint8Array.from(bytes), stopAtErrors: true, verbosity: 0, useWorkerFetch: false,
    disableFontFace: true, useSystemFonts: false, useWasm: false,
  })
  try {
    await blankFields(await task.promise, file, widgets)
  } catch (error) {
    if (error instanceof Error && 'statusCode' in error) throw error
    check(false, 'reference.pdf', 'Supply an intact PDF without a password.')
  } finally {
    await task.destroy()
  }
}

export async function pdf(file: FileData, widgets: Widgets) {
  const asset = decode(file.reference.pdf, 'reference.pdf')
  const { source } = file
  check(asset.bytes.length === source.byteLength && source.sha256 === asset.digest,
    'source', 'Match the digest and byte length to the embedded PDF.')
  check(/^%PDF-(?:1\.[0-7]|2\.0)[\r\n]/.test(asset.bytes.toString('latin1', 0, 10)) &&
    /startxref\s+\d{1,10}\s+%%EOF\s*$/.test(asset.bytes.subarray(-1024).toString('latin1')),
    'reference.pdf', 'Choose a complete PDF file.')
  await inspectPdf(asset.bytes, file, widgets)
  return asset
}
