import { useEffect, useState } from 'react'
import { ChartNoAxesCombined, BookOpen, Settings, Sparkles, Store } from 'lucide-react'
import type { Section } from '../shared/settings'
import { useSettings, type Preferences } from './settings/useSettings'
import { SettingsPage } from './settings/SettingsPage'
import { useMenu, type MenuState } from './products/useMenu'
import { Products } from './products/Products'
import { Menu } from './Menu'
import { Cart } from './Cart'
import { useOrder } from './order'
import { Sales } from './Sales'
import { Assistant } from './Assistant'
import { CheckoutDialogs } from './Payment'

type Page = 'Point of sale' | 'Menu items' | 'Sales' | Section
type HeaderProps = { page: Page; go: (page: Page) => void; ask: () => void }

function isSettings(page: Page): page is Section {
  return page !== 'Point of sale' && page !== 'Sales' && page !== 'Menu items'
}

function Header({ page, go, ask }: HeaderProps) {
  return <header className="app-header">
    <div className="brand"><img src="/brand.svg" alt=""/>Aurvenik</div>
    <nav aria-label="Main">
      <button aria-pressed={page === 'Point of sale'} onClick={() => go('Point of sale')}>
        <Store/> Point of sale
      </button>
      <button aria-pressed={page === 'Menu items'} onClick={() => go('Menu items')}>
        <BookOpen/> Menu items
      </button>
      <button aria-pressed={page === 'Sales'} onClick={() => go('Sales')}>
        <ChartNoAxesCombined/> Sales
      </button>
      <button aria-pressed={isSettings(page)} onClick={() => go(isSettings(page) ? page : 'general')}>
        <Settings/> Settings
      </button>
    </nav>
    <div className="header-end">
      <span className="local-label"><span/>Local demo</span>
      <button className="ask" onClick={ask}><Sparkles/> Ask AI</button>
    </div>
  </header>
}

function useNavigation(prefs: Preferences) {
  const [page, setPage] = useState<Page>('Point of sale')
  const [mobileCart, setMobileCart] = useState(false)
  useEffect(() => { document.title = 'Aurvenik · ' + (isSettings(page) ? 'Settings' : page) }, [page])
  function go(next: Page) {
    if (prefs.busy || (page === next && isSettings(page))) return
    if (prefs.dirty && !window.confirm('Discard unsaved changes?')) return
    prefs.discard()
    setPage(next)
    setMobileCart(false)
  }
  return { page, go, mobileCart, setMobileCart }
}

function Session({ menu }: { menu: MenuState }) {
  const prefs = useSettings()
  const { page, go, mobileCart, setMobileCart } = useNavigation(prefs)
  const [assistant, setAssistant] = useState(false)
  const order = useOrder(prefs.current.general.defaultService, menu)
  const closePayment = () => { if (order.receipt) go('Point of sale'); order.cancel() }

  return <>
    <Header page={page} go={go} ask={() => setAssistant(true)}/>
    {isSettings(page) ? <SettingsPage section={page} prefs={prefs} select={go}/> :
      page === 'Sales' ? <Sales/> :
      page === 'Menu items' ? <Products menu={menu} enabled={prefs.current.ai.enabled} settings={() => go('ai')}/> :
      <main className={mobileCart ? 'counter show-cart' : 'counter'}>
        <Menu order={order} enabled={prefs.current.ai.enabled} settings={() => go('ai')}
          showCart={() => setMobileCart(true)}/>
        <Cart order={order} enabled={prefs.current.ai.enabled} back={() => setMobileCart(false)}/>
      </main>}
    {assistant && <Assistant close={() => setAssistant(false)} openSettings={() => go('ai')}/>}
    <CheckoutDialogs order={order} close={closePayment}/>
  </>
}

export function App() {
  const { data, ...controls } = useMenu()
  if (data) return <Session menu={{ ...controls, data }}/>
  return <main className="m-auto text-center">
    {controls.failed ? <>
      <p role="alert">Could not load the menu. Check the local server.</p>
      <button className="primary mx-auto mt-4" disabled={controls.loading} onClick={controls.refresh}>Try again</button>
    </> : <p role="status">Loading the menu…</p>}
  </main>
}
