import type { PDFPageProxy } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'
import { maxEdge, maxPages, maxPixels, ReaderError } from './limits'
import type { Scan } from './ocr'
import { joinRows } from './rows'

// Load compatibility helpers with PDF.js only on PDF imports, including on older tablets.
async function pdfLibrary() {
  const { getDocument, GlobalWorkerOptions, OPS } = await import('pdfjs-dist/legacy/build/pdf.mjs')
  return { getDocument, GlobalWorkerOptions, OPS }
}

async function openPdf(data: Uint8Array, signal: AbortSignal) {
  const { getDocument, GlobalWorkerOptions } = await pdfLibrary()
  signal.throwIfAborted()
  GlobalWorkerOptions.workerSrc = workerUrl
  const base = new URL('/document-reader/', location.origin).href
  return getDocument({
    data, maxImageSize: maxPixels, canvasMaxAreaInBytes: maxEdge * maxEdge * 4,
    wasmUrl: base + 'wasm/', cMapUrl: base + 'cmaps/', standardFontDataUrl: base + 'standard_fonts/',
    useWorkerFetch: true, stopAtErrors: true,
  })
}

async function extractText(page: PDFPageProxy) {
  const view = page.getViewport({ scale: 1 })
  const { items } = await page.getTextContent()
  return joinRows(items.flatMap(item => {
    if (!('str' in item)) return []
    const [x, y] = view.convertToViewportPoint(item.transform[4], item.transform[5])
    return [{ text: item.str, x, y, width: item.width, height: item.height }]
  }))
}

// Some scanning apps add a selectable header or watermark over an image-only bill.
async function needsScan(page: PDFPageProxy, text: string) {
  if (!text) return true
  if (text.length > 120 || /\d.*\s.*\d/.test(text)) return false
  const { OPS } = await pdfLibrary()
  const ops = await page.getOperatorList()
  return ops.fnArray.some((op, i) => op === OPS.paintImageXObject && ops.argsArray[i][1] * ops.argsArray[i][2] > 200_000)
}

async function render(page: PDFPageProxy, signal: AbortSignal) {
  const canvas = document.createElement('canvas')
  const { width, height } = page.getViewport({ scale: 1 })
  const viewport = page.getViewport({ scale: Math.min(4, maxEdge / Math.max(width, height)) })
  canvas.width = Math.ceil(viewport.width)
  canvas.height = Math.ceil(viewport.height)
  const context = canvas.getContext('2d')
  if (!context) throw new ReaderError('Could not render this page. Try a JPEG or PNG instead.')
  const task = page.render({ canvas, viewport })
  const cancel = () => task.cancel()
  signal.addEventListener('abort', cancel, { once: true })
  try {
    await task.promise
    return context.getImageData(0, 0, canvas.width, canvas.height)
  } finally {
    signal.removeEventListener('abort', cancel)
    canvas.width = 0
  }
}

async function readPage(page: PDFPageProxy, scan: Scan, signal: AbortSignal, count: number) {
  try {
    const text = await extractText(page)
    if (!(await needsScan(page, text))) return text
    signal.throwIfAborted()
    const pixels = await render(page, signal)
    return await scan(pixels, 'Recognising page ' + count + '…') || text
  } finally {
    page.cleanup()
  }
}

export async function readPdf(data: Uint8Array, scan: Scan, progress: (text: string) => void, signal: AbortSignal) {
  const task = await openPdf(data, signal)
  let stopping: Promise<void> | undefined
  const cancel = () => { stopping = task.destroy() }
  signal.addEventListener('abort', cancel, { once: true })
  try {
    const pdf = await task.promise
    if (pdf.numPages > maxPages) throw new ReaderError('Split the PDF into files of up to 10 pages each.')
    const pages: string[] = []
    for (let i = 1; i <= pdf.numPages; i++) {
      signal.throwIfAborted()
      progress('Reading page ' + i + ' of ' + pdf.numPages + '…')
      pages.push(await readPage(await pdf.getPage(i), scan, signal, i))
    }
    return pages.join('\n\n')
  } finally {
    signal.removeEventListener('abort', cancel)
    await (stopping ?? task.destroy())
  }
}
