import { useEffect, useRef, useState } from 'react'
import { ChevronRight, Search } from 'lucide-react'
import { Photo } from '../../Photo'

export type Choice = { productId: string; name: string; summary: string; alert: boolean }
type Props = { items: Choice[]; selected: string; choose: (id: string) => void }

function ProductSelect({ items, selected, choose }: Props) {
  return <label className="workspace-label advice-select">Product
    <select className="workspace-control" value={selected} onChange={event => choose(event.target.value)}>
      {!selected && <option value="" disabled>Select a product</option>}
      {items.map(({ productId, name, summary }) =>
        <option key={productId} value={productId}>{name}{selected !== productId && ' · ' + summary}</option>)}
    </select>
  </label>
}

function useCurrentProduct(selected: string) {
  const current = useRef<HTMLButtonElement>(null)
  useEffect(() => { current.current?.scrollIntoView({ block: 'nearest' }) }, [selected])
  return current
}

export function Products(props: Props) {
  const { items, selected, choose } = props
  const [query, find] = useState('')
  const current = useCurrentProduct(selected)
  const matches = items.filter(item => item.name.toLowerCase().includes(query.trim().toLowerCase()))
  return <>
    <ProductSelect {...props}/>
    <aside className="advice-products" aria-label="Production priorities">
      <label className="search-box"><Search size={17}/>
        <input type="search" value={query} onChange={e => find(e.target.value)}
          placeholder="Find a product" aria-label="Find a product"/>
      </label>
      <div>
        {matches.map(item => <button key={item.productId} aria-pressed={selected === item.productId}
          ref={selected === item.productId ? current : undefined} onClick={() => choose(item.productId)}
          aria-label={'Advice for ' + item.name}>
          <Photo id={item.productId} name={item.name}/>
          <span><b>{item.name}</b><small data-alert={item.alert}>{item.summary}</small></span>
          <ChevronRight size={16}/>
        </button>)}
        {!matches.length && <p>No matching products.</p>}
      </div>
    </aside>
  </>
}
