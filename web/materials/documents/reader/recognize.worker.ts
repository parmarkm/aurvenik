import { createOCREngine, supportsFastBuild } from 'tesseract-wasm'
import core from '../../../../node_modules/tesseract-wasm/dist/tesseract-core.wasm?url'
import fallback from '../../../../node_modules/tesseract-wasm/dist/tesseract-core-fallback.wasm?url'
import english from '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz?url'
import { joinRows } from './rows'

async function fetchLocal(path: string) {
  const response = await fetch(path, { mode: 'same-origin', redirect: 'error' })
  if (!response.ok || !response.body) throw new Error()
  return response.body
}

async function initialize() {
  const [binary, language] = await Promise.all([fetchLocal(supportsFastBuild() ? core : fallback), fetchLocal(english)])
  const engine = await createOCREngine({ wasmBinary: await new Response(binary).arrayBuffer() })
  const stream = language.pipeThrough(new DecompressionStream('gzip'))
  engine.loadModel(await new Response(stream).arrayBuffer())
  return engine
}

let ready: ReturnType<typeof initialize> | undefined

self.onmessage = async (event: MessageEvent<ImageData>) => {
  try {
    const engine = await (ready ??= initialize())
    engine.loadImage(event.data)
    const words = engine.getTextBoxes('word', percent => postMessage({ percent }))
    engine.clearImage()
    postMessage({ text: joinRows(words.map(({ rect, text }) => ({
      text, x: rect.left, y: (rect.top + rect.bottom) / 2, height: rect.bottom - rect.top,
    }))) })
  } catch {
    postMessage({ error: true })
  }
}
