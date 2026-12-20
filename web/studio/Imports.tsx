import { useEffect, useRef, useState } from 'react'
import type { StudioPreview } from '../../shared/studio'
import type { StudioClient } from '../studioClient'
import * as api from './api'
import { Selection } from './Selection'
import { References } from './References'

function usePreview(siteId: string) {
  const current = useRef<AbortController | null>(null)
  const token = useRef('')
  const [error, warn] = useState('')
  const [preview, show] = useState<StudioPreview>()
  const [percent, progress] = useState<number>()
  function cancel() {
    current.current?.abort()
    if (token.current) void api.cancel(token.current).catch(() => {})
    token.current = ''
    show(undefined)
    progress(undefined)
    warn('')
  }
  useEffect(() => () => {
    current.current?.abort()
    if (token.current) void api.cancel(token.current).catch(() => {})
  }, [])
  const start = (file: File) => startPreview(file, siteId, { current, token, warn, show, progress })
  return { start, cancel, preview, error, percent }
}

type Upload = {
  current: { current: AbortController | null }; token: { current: string }
  progress: (v?: number) => void; warn: (message: string) => void; show: (data: StudioPreview) => void
}
async function startPreview(file: File, siteId: string, upload: Upload) {
  if (!file.size || file.size > 80 * 1024 * 1024) return upload.warn('Choose a JSON file up to 80 MiB.')
  const controller = new AbortController()
  upload.current.current = controller
  upload.warn('')
  upload.progress(0)
  try {
    const result = await api.preview(siteId, file, controller.signal, upload.progress)
    if (controller.signal.aborted) return
    upload.token.current = result.token
    upload.show(result)
  } catch (err) {
    if (!controller.signal.aborted) upload.warn(err instanceof Error ? err.message : 'Check the package.')
  } finally {
    if (!controller.signal.aborted) upload.progress()
  }
}

function Picker({ flow }: { flow: ReturnType<typeof usePreview> }) {
  const [file, choose] = useState<File>()
  const busy = flow.percent !== undefined
  return <div className="workspace-stack">
    <label className="workspace-label">Recipe package
      <input type="file" disabled={busy} accept=".json,application/json" onChange={e => choose(e.target.files?.[0])}/>
    </label>
    {busy && <p role="status"><progress value={flow.percent} max={100}/> {flow.percent === 100 ?
      'Checking the recipes, PDF and illustrations…' : 'Uploading ' + flow.percent + '%'}</p>}
    {flow.error && <p role="alert" className="workspace-error">{flow.error}</p>}
    <div>{busy ? <button className="secondary" onClick={flow.cancel}>Cancel upload</button> :
      <button className="primary" disabled={!file} onClick={() => file && flow.start(file)}>Preview import</button>}</div>
  </div>
}

export function Imports(client: StudioClient) {
  const flow = usePreview(client.siteId)
  return <>
    <section className="workspace-card workspace-stack">
      <h2>{client.intent?.reconcile ? 'Compare with the sample' : 'Import recipe references'}</h2>
      <p>Choose the original {client.intent?.productId ?? 'R04'} JSON package, up to 80 MiB. Preview is private.
        Only confirmed references are saved. Trial results and approvals cannot be imported.</p>
      {flow.preview ? <Selection data={flow.preview} client={client} cancel={flow.cancel}/> : <Picker flow={flow}/>}
    </section>
    <References {...client}/>
  </>
}
