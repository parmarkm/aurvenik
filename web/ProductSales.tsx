import { useState, type ReactNode } from 'react'
import { ArrowDown, ArrowDownUp, Search } from 'lucide-react'
import { rankProducts, type Metric, type ProductRow } from '../shared/productSales'
import { money } from './format'
import './product-sales.css'

type Sort = { by: Metric; change: (metric: Metric) => void }

function Columns({ by, change }: Sort) {
  const sortNames = { quantity: 'quantity', orders: 'orders', total: 'sales' }
  const labels = { quantity: 'Qty', orders: 'Orders', total: 'Sales' }
  const metrics: Metric[] = ['quantity', 'orders', 'total']
  return <thead><tr>
    <th scope="col">Product</th>
    {metrics.map(metric =>
      <th key={metric} scope="col" aria-sort={by === metric ? 'descending' : undefined}>
        <button aria-label={'Rank by ' + sortNames[metric]} onClick={() => change(metric)}>
          {by === metric ? <ArrowDown size={14}/> : <ArrowDownUp size={14}/>}
          {labels[metric]}
        </button>
      </th>)}
  </tr></thead>
}

function Row({ row, rank, width }: { row: ProductRow; rank: number; width: number }) {
  return <tr>
    <th scope="row">
      <div className="product-rank">
        <span>{rank}</span>
        <div>{row.name}
          <div className="rank-bar" aria-hidden="true"><div style={{ width: width + '%' }}/></div>
        </div>
      </div>
    </th>
    <td>{row.quantity}</td>
    <td>{row.orders}</td>
    <td>{money(row.total)}</td>
  </tr>
}

function ProductSearch({ query, edit }: { query: string; edit: (value: string) => void }) {
  return <label className="product-search">
    <Search size={17}/>
    <input aria-label="Search sold products" type="search" placeholder="Search sold products"
      value={query} onChange={e => edit(e.target.value)}/>
  </label>
}

type Props = { products: ProductRow[]; tabs?: ReactNode; ranking?: Metric }

export function ProductSales({ products, tabs, ranking = 'total' }: Props) {
  const [by, change] = useState<Metric>(ranking)
  const [query, edit] = useState('')
  if (!products.length) return <>{tabs}<p>No products sold today.</p></>
  const rows = by === 'total' ? products : rankProducts(products, by)
  const highest = rows[0][by] || 1
  const term = query.trim().toLowerCase()
  const visible = rows.map((row, i) => ({ row, rank: i + 1 }))
    .filter(({ row }) => row.name.toLowerCase().includes(term))
  return <section className="product-sales" aria-label="Sales by product">
    <div className="product-toolbar">{tabs}<ProductSearch query={query} edit={edit}/></div>
    {visible.length ? <div className="product-table">
      <table aria-label="Today’s sales by product">
        <Columns by={by} change={change}/>
        <tbody>{visible.map(({ row, rank }) =>
          <Row key={row.productId} row={row} rank={rank} width={100 * row[by] / highest}/>
        )}</tbody>
      </table>
    </div> : <p role="status">No matching products. Try another name.</p>}
  </section>
}
