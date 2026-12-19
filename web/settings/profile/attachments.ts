import { needsImage, pdfLimit, pdfStart, pngStart } from '../../../shared/profile/documents'
import { readPhoto } from '../../photoInput'
import { request } from '../../request'

function readPdf(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Unable to read this PDF.'))
    reader.onload = () => resolve(String(reader.result))
    reader.readAsDataURL(file)
  })
}

function safeName(name: string, extension: string) {
  const stem = name.replace(/\.[^.]*$/, '').replace(/[^a-zA-Z0-9 _-]/g, '_').trim().slice(0, 100)
  return (stem || 'document') + extension
}

export async function readAttachment(source: File, kind: string) {
  if (!source.size) throw new Error('This file is empty.')
  if (source.type !== 'application/pdf') {
    return { filename: safeName(source.name, '.png'), file: await readPhoto(source) }
  }
  if (needsImage(kind)) throw new Error('Choose an image for this document type.')
  if (source.size > pdfLimit) throw new Error('Choose a PDF up to 6 MB.')
  const start = await source.slice(0, 5).text()
  if (start !== '%PDF-') throw new Error('Select a valid PDF.')
  return { filename: safeName(source.name, '.pdf'), file: await readPdf(source) }
}

export async function downloadAttachment(revision: number, filename: string) {
  const { file } = await request<{ file: string }>('/api/company/documents/' + revision)
  const prefix = filename.endsWith('.png') ? pngStart : pdfStart
  if (!file.startsWith(prefix)) throw new Error('Unexpected attachment.')
  const bytes = Uint8Array.from(atob(file.slice(prefix.length)), char => char.charCodeAt(0))
  const anchor = document.createElement('a')
  anchor.href = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }))
  anchor.download = filename
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(anchor.href), 10000)
}
