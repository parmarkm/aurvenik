import { MemberSwitch } from './membership/Member'
import { useComposer } from './PromptRoute'
import { HeldOrders } from './holds/HeldOrders'
import { CakeSlice, Coffee, Croissant, LayoutGrid, Plus, Sandwich, ShoppingBag, Sparkles } from 'lucide-react'
import { ReplenishmentPicker } from './ReplenishmentPicker'
import { SearchBox } from './SearchBox'
import { Photo } from './Photo'
import type { ProductStock } from '../shared/stock'
import type { MenuProduct } from '../shared/products'
import { OrderAssistant } from './OrderAssistant'
import type { Order } from './order'
import { money } from './format'

const icons = new Map([
  ['Drinks', Coffee], ['Bakery', Croissant], ['Meals', Sandwich], ['Desserts', CakeSlice],
])

function StockLabel({ stock, purchased }: { stock: ProductStock; purchased: boolean }) {
  if (!stock.outlet && !stock.bakery) return null
  if (purchased) return <small className="block">{stock.outlet} available at outlet</small>
  return <small className="block">{stock.bakery + stock.outlet} available · {stock.outlet} outlet · {stock.bakery} bakery</small>
}

function Tile({ item, order }: { item: MenuProduct; order: Order }) {
  const count = order.lines.find(line => line.productId === item.id)?.quantity
  const stock = order.menu.data.stock?.[item.id]
  const unavailable = stock?.outlet === 0
  return <button className="tile" aria-label={'Add ' + item.name}
    disabled={order.stockBusy || order.heldStock || unavailable || count === 99 || (!count && order.items.length >= 100)} data-selected={!!count} onClick={() => order.change(item.id, 1)}>
    <Photo id={item.id} name={item.name}/>
    {count && <span className="badge">{count}</span>}
    <span className="tile-caption">
      <span><strong>{item.name}</strong><span className="price">{money(item.price)}</span>{stock && <StockLabel stock={stock} purchased={item.stockMode === 'purchased'}/>}</span>
      {unavailable
        ? <span className="stock-unavailable">No outlet stock</span>
        : <span className="add"><Plus size={18} strokeWidth={2.2}/></span>}
    </span>
  </button>
}

function matches(item: MenuProduct, search: string) {
  const keywords: Record<string, string> = { Cappuccino: 'coffee', 'Sourdough Loaf': 'bread', 'Iced Latte': 'coffee', 'Masala Chai': 'tea' }
  const extra = keywords[item.name] ?? ''
  return [item.name, item.category, extra, item.barcode].join(' ').toLowerCase().includes(search.toLowerCase().trim())
}

type CategoryProps = { items: MenuProduct[]; selected: string; select: (value: string) => void }

function Categories({ items, selected, select }: CategoryProps) {
  const names = ['All items', ...new Set(items.map(item => item.category))]
  return <div className="categories" role="group" aria-label="Categories">
    {names.map(name => {
      const Icon = icons.get(name) ?? LayoutGrid
      return <button key={name} aria-pressed={selected === name} onClick={() => select(name)}>
        <Icon size={18}/>{name}
      </button>
    })}
  </div>
}

type MenuProps = { order: Order; showCart: () => void; enabled: boolean; settings: () => void }

function OrderTools({ order, enabled, settings, search, change }: Omit<MenuProps, 'showCart'> & {
  search: string; change: (value: string) => void
}) {
  const [open, toggle] = useComposer('order')
  return <>
    <div className="menu-head">
      <h1>Menu</h1>
      <SearchBox order={order} value={search} change={change}/>
      <ReplenishmentPicker order={order}/>
      <button className="order-toggle" aria-expanded={open} onClick={() => toggle(!open)}>
        <Sparkles size={16}/>Order with AI
      </button>
    </div>
    {open && <OrderAssistant order={order} enabled={enabled} settings={settings}/>}
  </>
}

type Filters = {
  category: string; selectCategory: (name: string) => void
  search: string; setSearch: (text: string) => void
}

export function Menu({ order, showCart, filters, ...props }: MenuProps & { filters: Filters }) {
  const { category, selectCategory, search, setSearch } = filters
  const available = order.menu.data.products.filter(p => p.active)
  const selected = available.some(product => product.category === category) ? category : 'All items'
  const matchesCategory = (p: MenuProduct) => selected === 'All items' || selected === p.category
  const products = available.filter(p => matchesCategory(p) && matches(p, search))
  const reset = () => { selectCategory('All items'); setSearch('') }

  return <section className="menu" aria-label="Menu">
    <OrderTools order={order} search={search} change={setSearch} {...props}/>
    {order.member && <MemberSwitch check={order.member}/>}
    {order.stock.error && <p role="alert">{order.stock.error}</p>}
    {order.stock.pending && <button className="secondary" disabled={order.stock.busy} onClick={order.stock.retry}>Retry stock update</button>}
    {order.heldStock && <p>Reserved stock. Review quantity changes in the cart before charging.</p>}
    <Categories items={available} selected={selected} select={selectCategory}/>
    {order.items.length >= 100 && <p>Limit reached. Remove an item to add another product.</p>}
    <div className="tiles">
      {products.map(item => <Tile key={item.id} item={item} order={order}/>)}
    </div>
    {!products.length && <div className="no-results">
      <h2>No matching items</h2><button onClick={reset}>Show full menu</button>
    </div>}
    <MobileTotal order={order} enabled={props.enabled} open={showCart}/>
  </section>
}

function MobileTotal({ order, open, enabled }: {order: Order; open: () => void; enabled: boolean}) {
  return <div className="mobile-total">
    <HeldOrders order={order} enabled={enabled}/>
    <button className="primary" onClick={open}>
      <ShoppingBag size={19}/>View order ({order.count})<span className="ml-auto">{order.member?.blocked && order.count ? '—' : money(order.amount)}</span>
    </button>
  </div>
}
