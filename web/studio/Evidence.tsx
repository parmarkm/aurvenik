import { useRef, useState, type FormEvent } from 'react'
import type { EvidenceTarget } from '../../shared/studio'
import type { StudioClient } from '../studioClient'
import { Modal } from '../Modal'

export type Picker = { target: EvidenceTarget; saved: (id: string) => void }
type Props = { client: StudioClient; picker: Picker; close: () => void }
type FilePart = { type: string; uri: string }
const photos = 'image/jpeg,image/png,image/webp'

function useFile() {
  const [part, set] = useState<FilePart>()
  const [error, warn] = useState('')
  const [ready, progress] = useState(0)
  const active = useRef<FileReader | null>(null)
  function choose(file?: File) {
    active.current?.abort()
    set(undefined)
    progress(0)
    warn('')
    if (!file) return
    if (![...photos.split(','), 'application/pdf'].includes(file.type) || !file.size || file.size > 4194304) {
      return warn('Choose JPEG, PNG, WebP or PDF up to 4 MiB. On iPhone, export HEIC as JPEG or choose Camera → Formats → Most Compatible.')
    }
    const reader = new FileReader()
    active.current = reader
    reader.onprogress = e => progress(Math.round(e.loaded * 100 / file.size))
    reader.onerror = () => warn('Unable to read this file. Choose it again.')
    reader.onload = () => set({ type: file.type, uri: String(reader.result) })
    reader.readAsDataURL(file)
  }
  return { part, error, ready, choose }
}

function Inputs({ flow }: { flow: ReturnType<typeof useFile> }) {
  return <>
    <label className="workspace-label">Choose file
      <input type="file" accept={photos + ',application/pdf'} onChange={e => flow.choose(e.target.files?.[0])}/>
    </label>
    <label className="workspace-label">Take photo
      <input type="file" accept={photos} capture="environment" onChange={e => flow.choose(e.target.files?.[0])}/>
    </label>
    {flow.error && <p role="alert">{flow.error}</p>}
    {!flow.part && flow.ready > 0 && <progress value={flow.ready} max={100}/>}
  </>
}

function PhotoOptions({ part, target }: { part: FilePart; target: EvidenceTarget }) {
  const [angle, rotate] = useState(0)
  const [crop, select] = useState('full')
  return <>
    <div className="studio-crop" data-crop={crop}>
      <img alt="Attachment preview" src={part.uri} style={{ transform: 'rotate(' + angle + 'deg)' }}/>
    </div>
    <div className="workspace-fields">
      <label className="workspace-label">Crop
        <select value={crop} onChange={e => select(e.target.value)} className="workspace-control">
          <option value="full">Full image</option><option value="square">Square</option><option value="centre">Centre 75%</option>
        </select>
      </label>
      <button type="button" className="secondary" onClick={() => rotate((angle + 90) % 360)}>Rotate 90°</button>
      <input type="hidden" name="crop" value={crop + (angle || '')}/>
    </div>
    {target.runId && <BatchPhoto target={target}/>}
  </>
}

function BatchPhoto({ target }: { target: EvidenceTarget }) {
  return <>
    <label className="workspace-label">View
      <select className="workspace-control" name="angle" defaultValue={target.angle}>
        <option value="">Other evidence</option><option value="top">Top</option>
        <option value="side">Side</option><option value="cut">Cut</option>
      </select>
    </label>
    <label><input type="checkbox" name="ruler"/> Ruler and batch ID {target.batchId} are visible</label>
  </>
}

function prepare({ client, picker }: Props, part: FilePart, form: FormData) {
  const read = (key: string) => String(form.get(key) ?? '').trim()
  const angle = read('angle') as EvidenceTarget['angle']
  const caption = read('caption')
  client.confirm({
    action: 'attachEvidence', ...picker.target, caption, type: part.type, source: read('source'),
    data: part.uri.split(',')[1], crop: read('crop') || undefined,
    angle: angle || undefined, ruler: form.has('ruler') || undefined,
  }, [caption, read('source'), angle, picker.target.batchId, read('crop')].filter(Boolean).join(' · '),
  receipt => picker.saved(receipt.id))
}

export function EvidencePicker(props: Props) {
  const flow = useFile()
  const { part } = flow
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (part) prepare(props, part, new FormData(e.currentTarget))
  }
  return <Modal title="Private evidence" close={props.close}>
    <form className="workspace-stack" onSubmit={submit}>
      <Inputs flow={flow}/>
      {part?.type.startsWith('image/') && <PhotoOptions part={part} target={props.picker.target}/>}
      <label className="workspace-label">Caption<input className="workspace-control" name="caption" required maxLength={500}/></label>
      <label className="workspace-label">Source<input className="workspace-control" name="source" required maxLength={500}/></label>
      <p>Retain the private original. Display copies exclude camera metadata.</p>
      <button disabled={!part} className="primary">Review attachment</button>
    </form>
  </Modal>
}
