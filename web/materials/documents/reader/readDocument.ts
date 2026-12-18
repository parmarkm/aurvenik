import { checkImageSize } from './imageSize'
import { checkSize, checkText, identify, ReaderError } from './limits'
import { createScanner } from './ocr'
import { readPhoto } from './photo'
import { readPdf } from './pdf'

function readableError(error: unknown) {
  if (error instanceof ReaderError) return error
  if (error instanceof Error && error.name === 'PasswordException') {
    return new ReaderError('Choose an unlocked PDF or a photo of the document.')
  }
  return new ReaderError('Could not read this file. Try another PDF, PNG or JPEG, or enter the details manually.')
}

export async function readDocument(file: File, progress: (text: string) => void, signal: AbortSignal) {
  signal.throwIfAborted()
  checkSize(file.size)
  const scanner = createScanner(progress, signal)
  try {
    progress('Opening document…')
    const data = new Uint8Array(await file.arrayBuffer())
    signal.throwIfAborted()
    const format = identify(data)
    if (format !== 'pdf') checkImageSize(data, format)
    const text = format === 'pdf'
      ? await readPdf(data, scanner.scan, progress, signal)
      : await scanner.scan(await readPhoto(file, signal), 'Recognising text…')
    signal.throwIfAborted()
    return checkText(text)
  } catch (error) {
    signal.throwIfAborted()
    throw readableError(error)
  } finally {
    scanner.close()
  }
}
