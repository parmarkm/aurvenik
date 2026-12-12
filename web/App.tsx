import { useEffect, useState } from 'react'
import { ChartNoAxesCombined, Sparkles, Store } from 'lucide-react'
import { Menu } from './Menu'
import { Cart } from './Cart'
import { useOrder } from './order'
import { Sales } from './Sales'
import { Assistant } from './Assistant'
import { CheckoutDialogs } from './Payment'

type Page = 'Point of sale' | 'Sales'
type HeaderProps = { page: Page; go: (page: Page) => void; ask: () => void }

function Header({ page, go, ask }: HeaderProps) {
  return <header className="app-header">
    <div className="brand"><img src="/brand.svg" alt=""/>Aurvenik</div>
    <nav aria-label="Main">
      <button aria-pressed={page === 'Point of sale'} onClick={() => go('Point of sale')}>
        <Store/> Point of sale
      </button>
      <button aria-pressed={page === 'Sales'} onClick={() => go('Sales')}>
        <ChartNoAxesCombined/> Sales
      </button>
    </nav>
    <div className="header-end">
      <span className="local-label"><span/>Local demo</span>
      <button className="ask" onClick={ask}><Sparkles/> Ask AI</button>
    </div>
  </header>
}

export function App() {
  const [page, setPage] = useState<Page>('Point of sale')
  const [assistant, setAssistant] = useState(false)
  const [mobileCart, setMobileCart] = useState(false)
  const order = useOrder()
  const go = (p: Page) => { setPage(p); setMobileCart(false) }
  const closePayment = () => { if (order.receipt) go('Point of sale'); order.cancel() }
  useEffect(() => { document.title = 'Aurvenik · ' + page }, [page])

  return <>
    <Header page={page} go={go} ask={() => setAssistant(true)}/>
    {page === 'Sales' ? <Sales/> :
      <main className={mobileCart ? 'counter show-cart' : 'counter'}>
        <Menu order={order} showCart={() => setMobileCart(true)}/>
        <Cart order={order} back={() => setMobileCart(false)}/>
      </main>}
    {assistant && <Assistant close={() => setAssistant(false)}/>}
    <CheckoutDialogs order={order} close={closePayment}/>
  </>
}
