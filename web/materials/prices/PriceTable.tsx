import { useState } from 'react'
import { ArrowUpRight } from 'lucide-react'
import type { MaterialItem } from '../../../shared/materialCatalog'
import { businessDate, money } from '../../format'
import { materialQuantity } from '../stockAction'
import { priceText, rateOf, type Purchase } from './priceData'

export type ShowInvoice = (supplier: string, invoiceNumber: string) => void
type Props = { rows: Purchase[]; kind: MaterialItem['kind']; onInvoice?: ShowInvoice }

function Invoice({ row, kind, onInvoice }: Omit<Props, 'rows'> & { row: Purchase }) {
  return <tr>
    <th scope="row">{row.supplier}
      {onInvoice ? <button className="stock-link" aria-label={'View invoice ' + row.number + ' from ' + row.supplier}
        onClick={() => onInvoice(row.supplier, row.number)}>{row.number}<ArrowUpRight size={15}/></button> :
        <small>{row.number}</small>}
      <small className="price-mobile">{businessDate(row.day)}</small></th>
    <td className="price-wide">{businessDate(row.day)}</td>
    <td>{materialQuantity(Number(row.quantity) + Number(row.remainderMg ?? 0n) / 1000, kind)}
      <small className="price-mobile">{money(Number(row.amount))}</small></td>
    <td className="price-wide">{money(Number(row.amount))}</td>
    <td><b>{priceText(rateOf(row, kind))}</b></td>
  </tr>
}

export function PriceTable({ rows, kind, onInvoice }: Props) {
  const [limit, setLimit] = useState(25)
  return <section className="price-table workspace-card workspace-stack">
    <header className="material-line">
      <h3>Invoice prices</h3>
      <p>{rows.length} {rows.length === 1 ? 'purchase' : 'purchases'} · Latest first</p>
    </header>
    <table className="workspace-table" aria-label="Material prices by invoice">
      <thead><tr>
        <th scope="col">Supplier / invoice</th><th scope="col" className="price-wide">Invoice date</th>
        <th scope="col">Quantity<small className="price-mobile">Net amount</small></th>
        <th scope="col" className="price-wide">Net amount</th>
        <th scope="col">Per {kind === 'ingredient' ? 'kg' : 'unit'}</th>
      </tr></thead>
      <tbody>{rows.slice(-limit).reverse().map(row => <Invoice key={row.id} row={row} kind={kind} onInvoice={onInvoice}/>)}</tbody>
    </table>
    {rows.length > limit && <button className="secondary" onClick={() => setLimit(limit + 25)}>Show more prices</button>}
  </section>
}
