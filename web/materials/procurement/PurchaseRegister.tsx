import { useMemo, useState } from 'react'
import { ChevronRight, ClipboardList, FileScan, FileText, Plus, ShoppingBag, TrendingDown } from 'lucide-react'
import { billTotals } from '../../../shared/materialBills'
import { materialKey } from '../../../shared/materials'
import { businessDate, money } from '../../format'
import { invoiceDay } from '../bills/billDraft'
import { currentStatus, isDocument, label, names, type Document, type Kind, type Props } from './model'

type Register = {
  data: Props; manager: boolean; tab: Kind; select: (kind: Kind) => void
  create: () => void; low: () => void; open: (doc: Document) => void
}
const stages = [
  ['indent', 'Indents', ClipboardList, 'Request materials for the bakery or café.'],
  ['quote', 'Quotations', FileText, 'Record supplier prices against the same indent to compare offers.'],
  ['order', 'Purchase orders', ShoppingBag, 'Issue a PO, then receive invoices as the materials arrive.'],
] as const

function documents(data: Props) {
  const today = invoiceDay(Date.now())
  const items = new Map(data.book.items.map(item => [item.code, item.name]))
  return data.records.filter(isDocument).map(doc => {
    const status = currentStatus(data, doc, today)
    const active = status === 'open' || status === 'partial'
    const contents = doc.lines.map(line => items.get(line.code) ?? line.code).join(', ')
    const detail = doc.action === 'indent' ? contents : doc.supplier + (doc.action === 'quote' ? ' · ' + doc.reference : '')
    const search = materialKey([label(doc), detail, doc.actor, contents, ...doc.lines.map(row => row.code)].join(' '))
    return { doc, status, active, detail, search }
  }).sort((a, b) => Number(b.active) - Number(a.active) || b.doc.number - a.doc.number)
}

type Row = ReturnType<typeof documents>[number]

function Stages({ rows, tab, select }: Pick<Register, 'tab' | 'select'> & { rows: Row[] }) {
  return <nav aria-label="Purchasing" className="workspace-card buy-stages">
    {stages.map(([kind, name, Icon]) => {
      const count = rows.filter(row => row.doc.action === kind && row.active).length
      return <button key={kind} aria-pressed={tab === kind} onClick={() => select(kind)}>
        <Icon size={19}/><span>{name}</span><strong>{count} {kind === 'order' ? 'pending' : 'open'}</strong>
      </button>
    })}
  </nav>
}

function Entry({ row, open }: { row: Row; open: Register['open'] }) {
  const { doc, status, detail, active } = row
  const due = doc.action === 'quote' ? doc.validUntil : doc.neededBy
  const text = doc.action === 'quote' ? 'Valid until ' : 'Needed by '
  const count = doc.lines.length
  return <li>
    <button className="buy-row" onClick={() => open(doc)}>
      <span><b>{label(doc)}</b><small>{businessDate(doc.createdAt)} · {doc.actor}</small></span>
      <span><b>{detail}</b><small>{count} {count === 1 ? 'material' : 'materials'}{due && ' · ' + text + businessDate(due)}</small></span>
      <span>
        {doc.action !== 'indent' && <b>{money(billTotals(doc.lines).total)}</b>}
        <small data-active={active}>{status === 'partial' ? 'Partly received' : status}</small>
      </span>
      <ChevronRight size={17}/>
    </button>
  </li>
}

function RegisterList({ rows, tab, open }: Pick<Register, 'tab' | 'open'> & { rows: Row[] }) {
  const [query, search] = useState('')
  const [active, filter] = useState(false)
  const [limit, more] = useState(30)
  const stage = stages.find(row => row[0] === tab)!
  const result = rows.filter(row => (!active || row.active) && row.search.includes(materialKey(query)))
  if (!rows.length) return <div className="buy-empty">
    <h3>No {stage[1].toLowerCase()} yet</h3>
    <p>{stage[3]}</p>
  </div>
  return <>
    <div className="buy-search">
      <input className="workspace-control" type="search" aria-label={'Search ' + stage[1].toLowerCase()}
        placeholder="Number, supplier or material" value={query} onChange={e => search(e.target.value)}/>
      <label><input type="checkbox" checked={active} onChange={e => filter(e.target.checked)}/>Open only</label>
    </div>
    <ul>{result.slice(0, limit).map(row => <Entry key={row.doc.operationId} row={row} open={open}/>)}</ul>
    {result.length === 0 && <p role="status">No matching {stage[1].toLowerCase()}. Try changing the filters.</p>}
    {result.length > limit && <button className="secondary" onClick={() => more(limit + 30)}>Show more</button>}
  </>
}

export function PurchaseRegister(props: Register) {
  const { tab, data, select, manager, create, low, open } = props
  const rows = useMemo(() => documents(data), [data.records, data.book])
  return <>
    <Stages rows={rows} tab={tab} select={select}/>
    <section className="workspace-card workspace-stack buy-list">
      <div className="material-line">
        <h2>Purchasing</h2>
        <div className="material-tools">
          <button className="secondary" onClick={data.readDocument}><FileScan size={17}/>Read document</button>
          {tab === 'indent' && <button className="secondary" onClick={low}><TrendingDown size={17}/>From low stock</button>}
          {(manager || tab !== 'order') && <button className="primary" onClick={create}><Plus size={17}/>New {names[tab]}</button>}
        </div>
      </div>
      {tab === 'order' && !manager && <p>The owner or executive chef can issue a PO. Open a pending order to receive an invoice.</p>}
      <RegisterList key={tab} rows={rows.filter(row => row.doc.action === tab)} tab={tab} open={open}/>
    </section>
  </>
}
