import { useMemo, useRef, useState } from 'react'
import { Camera, FileUp } from 'lucide-react'
import { parsePurchaseDocument, type DocumentDraft, type DocumentKind } from '../../../shared/purchaseDocument'
import type { MaterialItem } from '../../../shared/materialCatalog'
import { Modal } from '../../Modal'
import { money } from '../../format'
import { useDuty, usePermission } from '../../StaffGate'
import { materialQuantity } from '../stockAction'
import { useReader } from './useReader'
import './reader.css'

type Props = {
  items: MaterialItem[]; initial: DocumentKind; close: () => void
  continueWith: (kind: DocumentKind, draft: DocumentDraft) => void
}

const labels = { invoice: 'Supplier invoice', quote: 'Quotation', indent: 'Purchase indent', order: 'Purchase order' }
const example = 'Supplier: City Mill\nInvoice No: CM-101\nDate: 13/12/2026\nWheat flour 2 kg Amount 100 Tax 5'

function Upload({ read }: Pick<ReturnType<typeof useReader>, 'read'>) {
  const upload = useRef<HTMLInputElement>(null)
  const camera = useRef<HTMLInputElement>(null)
  function choose(input: HTMLInputElement) {
    void read(input.files?.[0])
    input.value = ''
  }
  return <div className="material-tools">
    <input hidden ref={upload} type="file" accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
      aria-label="Upload purchase document" onChange={event => choose(event.target)}/>
    <input hidden ref={camera} type="file" capture="environment" accept="image/jpeg,image/png"
      aria-label="Capture purchase document" onChange={event => choose(event.target)}/>
    <button className="secondary" onClick={() => upload.current?.click()}><FileUp size={17}/>Choose file</button>
    <button className="secondary" onClick={() => camera.current?.click()}><Camera size={17}/>Take photo</button>
  </div>
}

function Preview({ draft, items }: { draft: DocumentDraft; items: MaterialItem[] }) {
  const { supplier, reference, date, total, lines, warnings } = draft
  const catalog = new Map(items.map(row => [row.code, row]))
  return <section className="document-preview" aria-label="Extracted details">
    <h3>{lines.length} matched {lines.length === 1 ? 'line' : 'lines'}</h3>
    <p>{[supplier, reference, date, total !== undefined ? money(total) : null].filter(Boolean).join(' · ')}</p>
    <ul>{lines.map(({ code, quantity, amount, tax }, index) => {
      const item = catalog.get(code)
      return item && <li key={index}>
        <strong>{item.name} · {materialQuantity(quantity, item.kind)}</strong>
        {amount !== undefined && <span>{money(amount)}{tax !== undefined && ' + ' + money(tax) + ' tax'}</span>}
      </li>
    })}</ul>
    {!!warnings.length && <div className="workspace-error">
      {warnings.slice(0, 6).map((warning, i) => <p key={i}>{warning}</p>)}
      {warnings.length > 6 && <p>{warnings.length - 6} more warnings. Check all rows against the original.</p>}
    </div>}
  </section>
}

function Source({ reader }: { reader: ReturnType<typeof useReader> }) {
  const { text, change, filename, progress, stop, error } = reader
  return <>
    <Upload read={reader.read}/>
    <p>PDF up to 10 pages, PNG or JPEG · 12 MB maximum. English text recognition runs on this device.</p>
    {filename && <p>{filename}</p>}
    {progress && <div role="status" className="material-line">
      {progress}<button className="secondary" onClick={stop}>Stop reading</button>
    </div>}
    {error && <p role="alert" className="workspace-error">{error}</p>}
    <label className="workspace-label">Document text
      <textarea className="workspace-control" rows={6} disabled={!!progress} value={text} maxLength={100000}
        onChange={event => change(event.target.value)} placeholder={'Paste or correct text here. Example\n' + example}/>
    </label>
  </>
}

export function ReadPurchase({ initial, items, close, continueWith }: Props) {
  const manager = usePermission('reviewStock')
  const canReceive = useDuty('materialReceipt')
  const [kind, choose] = useState(initial)
  const reader = useReader()
  const draft = useMemo(() => parsePurchaseDocument(reader.text, kind, items), [reader.text, kind, items])
  return <Modal title="Read document" close={close}>
    <div className="document-reader workspace-stack">
      <label className="workspace-label">Document type
        <select className="workspace-control" value={kind} onChange={event => choose(event.target.value as DocumentKind)}>
          {Object.entries(labels).map(([key, label]) =>
            (key !== 'order' || manager) && (key !== 'invoice' || canReceive) && <option key={key} value={key}>{label}</option>)}
        </select>
      </label>
      <Source reader={reader}/>
      {reader.text.trim() && <Preview draft={draft} items={items}/>}
      <p>Check every line against the original. Only the fields you confirm will be saved. Keep the original separately.</p>
      <div className="actions">
        <button className="secondary" onClick={close}>Cancel</button>
        <button className="primary" disabled={!!reader.progress || !reader.text.trim()}
          onClick={() => continueWith(kind, draft)}>Open editable draft</button>
      </div>
    </div>
  </Modal>
}
