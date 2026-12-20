import { useRef, useState } from 'react'
import { Download } from 'lucide-react'
import { ApiError } from '../request'
import { readEvidence, type Evidence } from './api'

const types = ['application/pdf', 'image/png', 'image/jpeg']
type Props = { attach: (file?: Evidence) => void; pending: (value: boolean) => void }

function fileContent(file: File): Promise<Evidence> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve({ name: file.name, type: file.type, data: String(reader.result).split(',')[1] })
    reader.onerror = reader.onabort = () => reject(new Error('Unable to read the selected file.'))
    reader.readAsDataURL(file)
  })
}

function useEvidence({ attach, pending }: Props) {
  const [error, warn] = useState('')
  const current = useRef(0)
  async function choose(file?: File) {
    const attempt = ++current.current
    attach()
    pending(!!file)
    warn('')
    if (!file) return
    if (!types.includes(file.type) || !file.size || file.size > 4 * 1024 * 1024) {
      return warn('Choose a PDF, PNG or JPEG up to 4 MiB, or remove this file.')
    }
    try {
      const content = await fileContent(file)
      if (current.current !== attempt) return
      attach(content)
      pending(false)
    } catch {
      if (current.current === attempt) warn('Cannot read this file. Choose it again or remove it.')
    }
  }
  return { choose, error }
}

export function Attachment(props: Props) {
  const input = useRef<HTMLInputElement>(null)
  const { choose, error } = useEvidence(props)
  function clear() {
    if (input.current) input.current.value = ''
    void choose()
  }
  return <div className="workspace-stack supply-attachment">
    <label className="workspace-label">Attach evidence
      <input type="file" ref={input} accept={types.join(',')} onChange={event => void choose(event.target.files?.[0])}/>
    </label>
    <div className="material-line">
      <small>Optional · PDF, PNG or JPEG up to 4 MiB · Images up to 25 megapixels</small>
      <button className="stock-link" type="button" onClick={clear}>Remove file</button>
    </div>
    {error && <p role="alert" className="workspace-error">{error}</p>}
  </div>
}

function download(file: Evidence) {
  const bytes = Uint8Array.from(atob(file.data), char => char.charCodeAt(0))
  const url = URL.createObjectURL(new Blob([bytes], { type: file.type }))
  const link = document.createElement('a')
  link.href = url
  link.download = file.name
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 30000)
}

export function DownloadEvidence({ id, name }: { id: string; name: string }) {
  const [busy, wait] = useState(false)
  const [error, warn] = useState('')
  async function retrieve() {
    wait(true)
    warn('')
    try { download(await readEvidence(id)) }
    catch (cause) { warn(cause instanceof ApiError ? cause.message : 'Unable to retrieve the original. Try again.') }
    finally { wait(false) }
  }
  return <div>
    <button className="stock-link" disabled={busy} onClick={() => void retrieve()}>
      <Download size={16}/>{busy ? 'Retrieving…' : 'Download ' + name}
    </button>
    {error && <p role="alert" className="workspace-error">{error}</p>}
  </div>
}
