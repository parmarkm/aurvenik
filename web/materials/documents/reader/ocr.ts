import { ReaderError } from './limits'

export type Scan = (image: ImageData, status: string) => Promise<string>
type Reply = { percent: number } | { text: string } | { error: true }

function unavailable() {
  return new ReaderError('Could not read this scan. Try a sharper image or enter the details manually.')
}

// One worker per document, only started if a page has no usable text layer.
// Termination also interrupts a running recognition on cancel or account switch.
export function createScanner(progress: (text: string) => void, signal: AbortSignal) {
  let worker: Worker | undefined
  const scan: Scan = async (image, status) => {
    signal.throwIfAborted()
    progress(status)
    signal.throwIfAborted()
    const engine = worker ??= new Worker(new URL('./recognize.worker.ts', import.meta.url), { type: 'module' })
    let abort: () => void
    return new Promise<string>((resolve, reject) => {
      abort = () => reject(signal.reason)
      signal.addEventListener('abort', abort, { once: true })
      engine.onerror = engine.onmessageerror = () => reject(unavailable())
      engine.onmessage = ({ data }: MessageEvent<Reply>) => {
        if ('error' in data) reject(unavailable())
        else if ('text' in data) resolve(data.text)
        else progress(status + ' ' + Math.round(data.percent) + '%')
      }
      engine.postMessage(image, [image.data.buffer])
    }).finally(() => signal.removeEventListener('abort', abort))
  }
  return { scan, close: () => worker?.terminate() }
}
