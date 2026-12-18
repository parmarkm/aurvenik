import { useState } from 'react'
import { ChevronRight, Package, Search, Wheat } from 'lucide-react'
import type { MaterialItem } from '../../shared/materialCatalog'
import { filtered, type Selection, type StockFilter, type StockRow } from './stockBook'
import { materialQuantity } from './stockAction'

export const initialSearch: Selection = { text: '', filter: 'all', category: '', kind: '' }
type Change = (value: Selection) => void
type Props = { rows: StockRow[]; query: Selection; update: Change; select: (item: MaterialItem) => void }

const filters: Record<StockFilter, string> = {
  all: 'All stock', available: 'In stock', low: 'Low stock', expired: 'Expired', tracked: 'With movements', custom: 'Custom items',
}

function Filters({ rows, query, update }: Omit<Props, 'select'>) {
  const options = rows.filter(({ item }) => !query.kind || item.kind === query.kind)
  const categories = [...new Set(options.map(row => row.item.category))].sort()
  return <div className="stock-search">
    <label><Search size={17}/><input type="search" className="workspace-control" aria-label="Search materials"
      placeholder="Search name, code or barcode" value={query.text}
      onChange={e => update({ ...query, text: e.target.value })}/></label>
    <select className="workspace-control" aria-label="Filter by type" value={query.kind}
      onChange={e => update({ ...query, category: '', kind: e.target.value })}>
      <option value="">All types</option><option value="ingredient">Ingredients</option><option value="packaging">Packaging</option>
    </select>
    <select className="workspace-control" aria-label="Filter by category" value={query.category}
      onChange={e => update({ ...query, category: e.target.value })}>
      <option value="">Category</option>{categories.map(name => <option key={name}>{name}</option>)}
    </select>
    <select className="workspace-control" aria-label="Filter by stock" value={query.filter}
      onChange={e => update({ ...query, filter: e.target.value as StockFilter })}>
      {Object.entries(filters).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
    </select>
  </div>
}

function Entry({ row: { item, balance, low }, select }: { row: StockRow; select: Props['select'] }) {
  const Icon = item.kind === 'ingredient' ? Wheat : Package
  const format = (amount = 0) => materialQuantity(amount, item.kind)
  return <li>
    <button className="stock-grid" onClick={() => select(item)} aria-label={'View ' + item.name + ' ' + item.code}>
      <span className="stock-name">
        <span className="stock-icon"><Icon size={18}/></span>
        <span><strong>{item.name}</strong><small>{item.code} · {item.category}</small></span>
      </span>
      <span>{format(balance?.received)}</span>
      <span>{format(balance?.used)}</span>
      <span>{format(balance?.onHand)}</span>
      <span className="stock-state" data-alert={!!balance?.expired || low}>
        <b>{format(balance?.available)}</b>
        {balance?.expired ? <small>Expired stock</small> : low && <small>Reorder</small>}
      </span>
      <ChevronRight size={16}/>
    </button>
  </li>
}

export function StockTable({ rows, query, update, select }: Props) {
  const [limit, more] = useState(25)
  const found = filtered(rows, query)
  return <section aria-label="Material catalogue" className="workspace-card stock-list">
    <Filters rows={rows} query={query} update={value => { more(25); update(value) }}/>
    <div className="material-line"><span>{found.length} of {rows.length} materials</span>
      {query !== initialSearch && <button onClick={() => update(initialSearch)}>Clear filters</button>}
    </div>
    <div className="stock-grid stock-head">
      <span>Material</span><span>Received</span><span>Used</span><span>On hand</span><span>Available</span>
    </div>
    {!found.length && <p>No matches. Check the filters or add a material.</p>}
    <ul>{found.slice(0, limit).map(row => <Entry key={row.item.code} row={row} select={select}/>)}</ul>
    {found.length > limit && <button className="secondary" onClick={() => more(limit + 25)}>Show more materials</button>}
  </section>
}
