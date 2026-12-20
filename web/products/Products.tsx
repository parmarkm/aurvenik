import { AISettingsButton } from '../AISettingsButton'
import { useComposer } from '../PromptRoute'
import { useState } from 'react'
import { ChevronRight, Plus, RefreshCw, Search, Sparkles } from 'lucide-react'
import type { MenuData, MenuProduct } from '../../shared/products'
import type { ProductStock } from '../../shared/stock'
import { money } from '../format'
import { Photo } from '../Photo'
import { ItemEditor } from './ItemEditor'
import type { Item } from './editor'
import { MenuPrompt } from './MenuPrompt'
import type { MenuState } from './useMenu'
import { itemStatus, ruleNames } from './stockRules'
import './products.css'

type Props = { menu: MenuState; enabled: boolean; settings: () => void }
type Open = (item?: Item) => void

function ProductRow({ item, stock, open }: { item: MenuProduct; stock?: ProductStock; open: Open }) {
  const status = itemStatus(item, stock)
  return <button className="product-row" aria-label={'Edit ' + item.name} onClick={() => open(item)}>
    <Photo id={item.id} name={item.name}/>
    <span className="product-title">
      <b>{item.name}</b>
      <span>{item.category} · {ruleNames[item.stockMode ?? 'batch']}</span>
      {item.barcode && <span>{item.barcode}</span>}
    </span>
    <span className="availability" data-available={status.ready} data-warning={status.warning}>{status.label}</span>
    <strong>{money(item.price)}</strong>
    <ChevronRight size={18}/>
  </button>
}

type Filter = { query: string; filter: string }
type ListProps = { data: MenuData; open: Open; criteria: Filter; change: (filter: Filter) => void }

function useFilters(show: (visible: boolean) => void) {
  const [criteria, change] = useState<Filter>({ query: '', filter: 'All' })
  function lookup({ query, filter }: Filter) {
    change({ query, filter })
    show(false)
  }
  return { criteria, change, lookup }
}

function matchingItems({ products, stock }: MenuData, { query, filter }: Filter) {
  return products.filter(item => {
    if (filter === 'Archived' && item.active) return false
    if (filter === 'Available' && !itemStatus(item, stock?.[item.id]).ready) return false
    return [item.name, item.category, item.barcode].join(' ').toLowerCase().includes(query.toLowerCase().trim())
  })
}

function ProductList({ data, open, criteria, change }: ListProps) {
  const { query, filter } = criteria
  const matches = matchingItems(data, criteria)
  return <>
    <div className="product-filters">
      <div className="search-box"><Search size={18}/>
        <input aria-label="Find menu items" placeholder="Name, category or barcode" value={query}
          onChange={e => change({ query: e.target.value, filter })}/>
      </div>
      <div role="group" aria-label="Availability">
        {['All', 'Available', 'Archived'].map(label => <button key={label}
          aria-pressed={label === filter} onClick={() => change({ query, filter: label })}>{label}</button>)}
      </div>
    </div>
    <div className="product-list">
      {matches.map(item => <ProductRow key={item.id} item={item} stock={data.stock?.[item.id]} open={open}/>)}
      {!matches.length && <p>No items match this search and availability.</p>}
    </div>
  </>
}

type Actions = { menu: MenuState; toggle: () => void; ai: boolean; open: Open }

function ProductHeader({ menu, toggle, ai, open }: Actions) {
  const { products } = menu.data
  const count = products.filter(p => p.active).length
  return <div className="product-heading">
    <div>
      <h1>Menu items</h1>
      <p>{count} active · {products.length - count} archived</p>
    </div>
    <button className="secondary" onClick={menu.refresh} disabled={menu.loading} aria-label="Refresh menu">
      <RefreshCw size={17} className={menu.loading ? 'animate-spin' : ''}/>
    </button>
    <button className="order-toggle" aria-expanded={ai} onClick={toggle}><Sparkles size={16}/>Edit with AI</button>
    <button className="primary" onClick={() => open()}><Plus size={18}/>Add item</button>
  </div>
}

function LocalNotice({ settings }: Pick<Props, 'settings'>) {
  return <div className="order-ai setup-ai">
    <p>Local menu commands are available. Enable AI for other changes.</p>
    <AISettingsButton open={settings}/>
  </div>
}

export function Products({ menu, enabled, settings }: Props) {
  const [editor, setEditor] = useState<{ item?: Item; data: MenuState['data'] }>()
  const [ai, show] = useComposer('menu')
  const [message, notify] = useState('')
  const { criteria, change, lookup } = useFilters(show)
  function open(item?: Item) {
    notify('')
    show(false)
    setEditor({ item, data: menu.data })
  }
  function saved(item: Item) {
    notify(item.name + (item.active ? ' saved. Check the current order before charging.' : ' archived.'))
    setEditor(undefined)
  }
  return <main className="products-scroll"><div className="products-page">
    <ProductHeader menu={menu} toggle={() => { show(!ai); notify('') }} ai={ai} open={open}/>
    {ai && !enabled && <LocalNotice settings={settings}/>}
    {ai && <MenuPrompt key={menu.data.revision} data={menu.data} open={open} lookup={lookup}/>}
    {message && <p role="status">{message}</p>}
    {menu.failed && <p role="alert">Could not refresh. Check the connection and try again.</p>}
    <ProductList data={menu.data} open={open} criteria={criteria} change={change}/>
    {editor && <ItemEditor menu={{ ...menu, data: editor.data }} initial={editor.item} close={() => setEditor(undefined)} saved={saved}/>}
  </div></main>
}
