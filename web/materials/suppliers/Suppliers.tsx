import { useMemo, useState } from 'react'
import { Building2, ChevronRight, Plus, Search } from 'lucide-react'
import { materialKey } from '../../../shared/materials'
import type { ProcurementInput, ProcurementRecord } from '../../../shared/procurement'
import { money } from '../../format'
import { usePermission } from '../../StaffGate'
import type { MaterialBook } from '../api'
import { searchSuppliers, supplierDirectory, supplierStatus, type Supplier } from './directory'
import { SupplierProfile } from './SupplierProfile'
import './suppliers.css'

export type SupplierProps = {
  book: MaterialBook
  records: ProcurementRecord[]
  query?: string
  refresh: () => void
  bill: (supplier: string) => void
  quote?: (supplier: string) => void
  order: (supplier: string) => void
  showPurchase?: (id: string) => void
  edit: (supplier: string) => void
  save: (input: ProcurementInput) => Promise<ProcurementRecord>
}

function Row({ row: { key, name, profile, totals, accounts }, select }: { row: Supplier; select: (key: string) => void }) {
  const contact = [profile?.contact, profile?.phone].filter(Boolean).join(' · ') || profile?.email
  const status = supplierStatus(profile)
  return <li>
    <button className="supplier-row" aria-label={'View supplier ' + name} onClick={() => select(key)}
      aria-description={status + ' · ' + money(totals.due) + ' due · ' + money(totals.credit) + ' credit'}>
      <span className="stock-name">
        <span className="stock-icon"><Building2 size={18}/></span>
        <span><strong>{name}</strong><small>{contact || (profile ? profile.gstin : 'From purchase bills')}</small>
          {profile?.active && !!profile.creditDays && <small>
            {profile.creditDays}{profile.creditDays === 1 ? ' day' : ' days'} credit
          </small>}
          <small className="supplier-mobile">{status}</small></span>
      </span>
      <span className="supplier-status" data-active={profile?.active}>{status}</span>
      <span>{accounts.length}</span>
      <span>{money(totals.total)}</span>
      <span><strong>{money(totals.due)}</strong>
        {!!totals.credit && <small>{money(totals.credit)} credit</small>}</span>
      <ChevronRight size={17}/>
    </button>
  </li>
}

function useDirectory({ book, records, query = '' }: SupplierProps) {
  const rows = useMemo(() => supplierDirectory(records, book), [records, book])
  const [key, select] = useState(materialKey(query))
  const [text, change] = useState(query)
  const [filter, setFilter] = useState('')
  const [limit, more] = useState(25)
  const found = rows.find(row => row.key === key)
  const matches = searchSuppliers(rows, text, filter)
  return {
    rows, found, matches, text, filter, limit, more, select,
    search(value: string) { change(value); more(25) },
    mode(value: string) { setFilter(value); more(25) },
    back() { select(''); if (text === query) change('') },
  }
}

function Filters({ text, search, filter, mode }: ReturnType<typeof useDirectory>) {
  return <div className="supplier-search">
    <label><Search size={17} aria-hidden="true"/>
      <input className="workspace-control" type="search" value={text} aria-label="Search suppliers"
        placeholder="Name, contact, GSTIN or invoice" onChange={event => search(event.target.value)}/>
    </label>
    <select className="workspace-control" value={filter} aria-label="Filter suppliers" onChange={event => mode(event.target.value)}>
      <option value="">All suppliers</option>
      {['Active', 'Inactive', 'Unregistered', 'Outstanding', 'Offers credit', 'Supplier credit'].map(label => <option key={label}>{label}</option>)}
    </select>
  </div>
}

function Results({ matches, limit, more, select }: ReturnType<typeof useDirectory>) {
  if (!matches.length) return <p role="status">No matching suppliers. Try another name or change the filter.</p>
  return <>
    <div>
      <div className="supplier-row stock-head" aria-hidden="true">
        <span>Supplier</span><span>Status</span><span>Bills</span><span>Billed</span><span>Outstanding</span>
      </div>
      <ul>{matches.slice(0, limit).map(row => <Row key={row.key} row={row} select={select}/>)}</ul>
    </div>
    {matches.length > limit && <button className="secondary" onClick={() => more(limit + 25)}>Show more suppliers</button>}
  </>
}

export function Suppliers(props: SupplierProps) {
  const directory = useDirectory(props)
  const canEdit = usePermission('reviewStock')
  if (directory.found) return <SupplierProfile {...props} row={directory.found} back={directory.back}/>
  return <section className="workspace-card workspace-stack supplier-directory" aria-label="Supplier directory">
    <div className="material-line">
      <div><h2>Suppliers</h2><p>Profiles, purchase history and balances</p></div>
      {canEdit && <button className="primary" onClick={() => props.edit('')}><Plus size={17}/>Add supplier</button>}
    </div>
    {directory.rows.length ? <><Filters {...directory}/><Results {...directory}/></> :
      <p role="status">{canEdit ? 'Add your first supplier to request a quote or place an order.' :
        'Ask the owner or executive chef to add a supplier.'} Suppliers from existing bills also appear here.</p>}
  </section>
}
