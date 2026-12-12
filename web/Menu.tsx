import { useEffect, useRef, useState } from 'react'
import { CakeSlice, Coffee, Croissant, LayoutGrid, Plus, Sandwich, Search, ShoppingBag, X } from 'lucide-react'
import { catalog } from '../shared/catalog'
import type { Product } from '../shared/contracts'
import type { Order } from './order'
import { money } from './format'

const categories = [
  ['All items', LayoutGrid], ['Drinks', Coffee], ['Bakery', Croissant],
  ['Meals', Sandwich], ['Desserts', CakeSlice],
] as const

function SearchBox({ value, change }: { value: string; change: (s: string) => void }) {
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const focus = (event: KeyboardEvent) => {
      if (event.key !== '/' || document.querySelector('[role="dialog"]')) return
      event.preventDefault()
      input.current?.focus()
    }
    document.addEventListener('keydown', focus)
    return () => document.removeEventListener('keydown', focus)
  }, [])
  return <div className="search-box">
    <Search size={19}/>
    <input aria-label="Search menu" ref={input} placeholder="Search menu..." value={value}
      onKeyDown={e => { if (e.key === 'Escape') change('') }}
      onChange={e => change(e.target.value)}/>
    {value ? <button onClick={() => change('')} aria-label="Clear search"><X size={17}/></button> : <kbd>/</kbd>}
  </div>
}

export function Photo({ id }: { id: string }) {
  const index = catalog.findIndex(p => p.id === id)
  const x = (index % 3) * 50
  const y = Math.floor(index / 3) * 100 / 3
  return <span aria-hidden="true" className="photo">
    <span style={{ backgroundPosition: x + '% ' + y + '%' }}/>
  </span>
}

function Tile({ item, order }: { item: Product; order: Order }) {
  const count = order.lines.find(line => line.productId === item.id)?.quantity
  return <button className="tile" aria-label={'Add ' + item.name}
    disabled={count === 99} data-selected={!!count} onClick={() => order.change(item.id, 1)}>
    <Photo id={item.id}/>
    {count && <span className="badge">{count}</span>}
    <span className="tile-caption">
      <span><strong>{item.name}</strong><span className="price">{money(item.price)}</span></span>
      <span className="add"><Plus size={18} strokeWidth={2.2}/></span>
    </span>
  </button>
}

function matches(item: Product, search: string) {
  const keywords: Record<string, string> = { coffee: 'coffee latte art', bread: 'bread loaf', latte: 'coffee', chai: 'tea' }
  const extra = keywords[item.id] ?? ''
  return [item.name, item.category, extra].join(' ').toLowerCase().includes(search.toLowerCase().trim())
}

function Categories({selected, select}: {selected: string; select: (value:string) => void}) {
  return <div className="categories" role="group" aria-label="Categories">
      {categories.map(([name, Icon]) =>
        <button key={name} aria-pressed={selected === name} onClick={() => select(name)}>
          <Icon size={18}/>{name}
        </button>)}
    </div>
}

export function Menu({ order, showCart }: { order: Order; showCart: () => void }) {
  const [selected, setSelected] = useState('All items')
  const [search, setSearch] = useState('')
  const matchesCategory = (p: Product) => selected === 'All items' || selected === p.category
  const products = catalog.filter(p => matchesCategory(p) && matches(p, search))
  const reset = () => { setSelected('All items'); setSearch('') }

  return <section className="menu" aria-label="Menu">
    <div className="menu-head">
      <h1>Menu</h1>
      <SearchBox value={search} change={setSearch}/>
    </div>
    <Categories selected={selected} select={setSelected}/>
    <div className="tiles">
      {products.map(item => <Tile key={item.id} item={item} order={order}/>)}
    </div>
    {!products.length && <div className="no-results">
      <h2>No matching items</h2><button onClick={reset}>Show full menu</button>
    </div>}
    <MobileTotal order={order} open={showCart}/>
  </section>
}

function MobileTotal({ order, open }: {order: Order; open: () => void}) {
  return <div className="mobile-total">
    <button className="primary" onClick={open}>
      <ShoppingBag size={19}/>View order ({order.count})<span className="ml-auto">{money(order.amount)}</span>
    </button>
  </div>
}
