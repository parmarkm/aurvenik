import { useEffect, useRef, useState } from 'react'

type Source = { filename: string; progress: string; text: string; error: string }
const blank = { filename: '', progress: '', text: '', error: '' }

async function extract(file: File, signal: AbortSignal, set: (patch: Partial<Source>) => void) {
  try {
    const { readDocument } = await import('./reader/readDocument')
    const text = await readDocument(file, progress => set({ progress }), signal)
    set({ text, progress: '' })
  } catch (cause) {
    const error = cause instanceof Error ? cause.message : 'Could not read document. Paste the text instead.'
    set({ error, progress: '' })
  }
}

export function useReader() {
  const [source, set] = useState<Source>(blank)
  const current = useRef<AbortController | null>(null)
  useEffect(() => () => current.current?.abort(), [])
  function update(patch: Partial<Source>) {
    set(previous => ({ ...previous, ...patch }))
  }
  function stop() {
    current.current?.abort()
    update({ progress: '' })
  }
  function read(file?: File) {
    if (!file) return
    stop()
    const controller = new AbortController()
    current.current = controller
    const { signal } = controller
    set({ ...blank, filename: file.name, progress: 'Opening document…' })
    return extract(file, signal, patch => { if (!signal.aborted) update(patch) })
  }
  return { ...source, change: (text: string) => update({ text }), read, stop }
}
