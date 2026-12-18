import { useState, type FormEvent } from 'react'
import { latestSuppliers } from '../../../shared/procurement'
import { newId } from '../../operation'
import { invoiceDay } from '../bills/billDraft'
import { DocumentLines } from './DocumentLines'
import { review, start, type Draft } from './draft'
import { activeSupplier, currentStatus, isDocument, label, names, type Proposal, type Props } from './model'

type Fields = { data: Props; draft: Draft; edit: (draft: Draft) => void; manager: boolean }
type Editor = Fields & { check: (input: Proposal) => void; cancel: () => void; hint?: string }

function Supplier({ data, draft, edit, manager }: Fields) {
  const profiles = latestSuppliers(data.records).filter(row => row.active)
  const active = activeSupplier(data.records, draft.supplier ?? '')
  const missing = draft.supplier && !active ? draft.supplier : ''
  return <div className="buy-supplier">
    <label className="workspace-label">Supplier
      <select className="workspace-control" aria-label="Supplier" required value={active?.supplier ?? ''} disabled={draft.locked && !!draft.quoteId}
        onChange={e => edit({ ...draft, supplier: e.target.value })}>
        <option value="">Choose an active supplier</option>
        {profiles.map(row => <option key={row.operationId} value={row.supplier}>{row.supplier}</option>)}
      </select>
    </label>
    {manager && !(draft.locked && draft.quoteId) && <button type="button" className="secondary"
      onClick={() => data.addSupplier(missing || undefined)}>Add supplier</button>}
    {!!missing && <p role="alert">{missing} has no active supplier profile.</p>}
    {!manager && !profiles.length && <p>Ask the owner or executive chef to add a supplier.</p>}
  </div>
}

function Dates({ draft, edit }: Fields) {
  if (draft.action !== 'quote') return <label className="workspace-label">Needed by
    <input className="workspace-control" type="date" value={draft.neededBy ?? ''}
      onChange={e => edit({ ...draft, neededBy: e.target.value })}/>
  </label>
  return <>
    <label className="workspace-label">Quote reference
      <input className="workspace-control" required maxLength={64} value={draft.reference ?? ''}
        onChange={e => edit({ ...draft, reference: e.target.value })}/>
    </label>
    <label className="workspace-label">Quote date
      <input className="workspace-control" type="date" required value={draft.date ?? ''}
        onChange={e => edit({ ...draft, date: e.target.value })}/>
    </label>
    <label className="workspace-label">Valid until
      <input className="workspace-control" type="date" value={draft.validUntil ?? ''}
        onChange={e => edit({ ...draft, validUntil: e.target.value })}/>
    </label>
  </>
}

function useSource({ draft, data, edit }: Fields) {
  const today = invoiceDay(Date.now())
  const current = draft.quoteId ?? draft.indentId
  const options = data.records.filter(isDocument).filter(row => row.operationId === current ||
    (currentStatus(data, row, today) === 'open' && (row.action === 'indent' || (draft.action === 'order' && row.action === 'quote'))))
  const started = draft.lines.some(row => row.material || row.quantity || row.amount || row.tax)
  function choose(id: string) {
    const row = options.find(doc => doc.operationId === id)
    const quote = row?.action === 'quote'
    if (!started && row) {
      const source = quote ? { quoteId: id } : { indentId: id, supplier: draft.supplier }
      const next = start({ ...source, action: draft.action }, data, today)
      return edit({ ...next, notes: draft.notes, reference: draft.reference, date: draft.date,
        validUntil: draft.validUntil, neededBy: draft.neededBy || next.neededBy })
    }
    edit({ ...draft, quoteId: quote ? id : undefined, indentId: quote ? row.indentId : id || undefined,
      supplier: draft.supplier || (quote ? row.supplier : undefined) })
  }
  return { choose, options, current }
}

function Source(props: Fields) {
  const { draft } = props
  const { choose, options, current } = useSource(props)
  return <label className="workspace-label">Linked document
    <select className="workspace-control" aria-label="Linked document" disabled={draft.locked} value={current ?? ''} onChange={e => choose(e.target.value)}>
      <option value="">Direct {names[draft.action]}</option>
      {options.map(doc => <option key={doc.operationId} value={doc.operationId}>{label(doc)} · {
        doc.action === 'quote' ? doc.supplier + ' · ' + doc.reference : doc.lines.map(line => line.code).join(', ')
      }</option>)}
    </select>
  </label>
}

export function DocumentEditor(props: Editor) {
  const { data, draft, edit, cancel, check, hint } = props
  const [error, warn] = useState('')
  function submit(event: FormEvent) {
    event.preventDefault()
    const result = review(draft, data, newId(), invoiceDay(Date.now()))
    if (typeof result === 'string') return warn(result)
    check(result)
  }
  return <form onSubmit={submit} className="buy-editor workspace-stack">
    {hint && <p className="workspace-status">{hint}</p>}
    {draft.action !== 'indent' && <><Source {...props}/><Supplier {...props}/></>}
    <div className="buy-dates"><Dates {...props}/></div>
    <DocumentLines {...props}/>
    <label className="workspace-label">Notes
      <input className="workspace-control" value={draft.notes ?? ''} maxLength={400}
        onChange={e => edit({ ...draft, notes: e.target.value })} placeholder="Optional instructions"/>
    </label>
    {error && <p role="alert" className="workspace-error">{error}</p>}
    <div className="actions">
      <button type="button" className="secondary" onClick={cancel}>Cancel</button>
      <button className="primary">Review {names[draft.action]}</button>
    </div>
  </form>
}
