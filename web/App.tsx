import './workspace.css'
import { lazy, Suspense } from 'react'
import { NightClose } from './closing/NightClose'
import { useBooksGuard } from './useBooksGuard'
import { useStaff, useSwitchGuard } from './StaffGate'
import { useEffect, useState } from 'react'
import { destination, PromptRoute, type Request } from './PromptRoute'
import { Header, isSettings, staffPage, type Page } from './Header'
import { batchWorkspace } from './batches/workspace'
import { Batches } from './batches/Batches'
import { Recipes } from './recipes/Recipes'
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

const Materials = lazy(() => import('./materials/Materials').then(module => ({ default: module.Materials })))
const Books = lazy(() => import('./books/Books'))
const Activity = lazy(() => import('./activity/Activity'))
const Dashboard = lazy(() => import('./dashboard/Dashboard').then(module => ({ default: module.Dashboard })))
const Staff = lazy(() => import('./staff/Staff').then(module => ({ default: module.Staff })))

function useNavigation(prefs: Preferences, books: ReturnType<typeof useBooksGuard>) {
  const [startProductId, chooseBatch] = useState<string>()
  const [pending, queue] = useState<Request>()
  const role = useStaff().user?.role
  const [page, setPage] = useState<Page>(staffPage(role, 'Point of sale') ? 'Point of sale' : 'Batches')
  const [mobileCart, setMobileCart] = useState(false)
  const title = page === 'Batches' ? batchWorkspace(role).title : isSettings(page) ? 'Settings' : page
  useEffect(() => { document.title = 'Aurvenik · ' + title }, [title])
  function go(next: Page, request?: Request) {
    if (!staffPage(role, next) || !books.leave()) return
    const sameEditor = page === next && isSettings(page)
    if (prefs.busy || (sameEditor && !request)) return
    if (!sameEditor && (prefs.dirty || prefs.privateDirty) && !window.confirm('Discard unsaved changes?')) return
    chooseBatch(undefined)
    queue(request)
    if (!sameEditor) prefs.discard()
    setPage(next)
    if (request || (page === 'Point of sale' && next === page)) setMobileCart(false)
    return true
  }
  const openBatch = (id: string) => { if (go('Batches')) chooseBatch(id) }
  return { page, go, mobileCart, setMobileCart, openBatch, startProductId, route: { pending, clear: () => queue(undefined) } }
}

const workspaces = { Batches, Recipes, 'Menu items': Products }

function useMenuFilters() {
  const [category, selectCategory] = useState('All items')
  const [search, setSearch] = useState('')
  return { category, selectCategory, search, setSearch }
}

function Session({ menu }: { menu: MenuState }) {
  const prefs = useSettings()
  const books = useBooksGuard()
  const { page, go, mobileCart, setMobileCart, openBatch, startProductId, route } = useNavigation(prefs, books)
  const [assistant, setAssistant] = useState(false)
  const filters = useMenuFilters()
  const Workspace = page === 'Batches' || page === 'Recipes' || page === 'Menu items' ? workspaces[page] : null
  const enabled = prefs.current.ai.enabled
  const settings = () => go('ai')
  const order = useOrder(prefs.current.general.defaultService, menu)
  useSwitchGuard(order, prefs, books.pending)
  const closePayment = () => { if (order.receipt) go('Point of sale'); order.cancel() }

  function launch(request: Request) {
    if (enabled && go(destination[request.task], request)) setAssistant(false)
  }
  return <PromptRoute.Provider value={route}>
    <Header blocked={books.busy} count={order.count} logo={prefs.current.branding.primaryLogo} page={page} go={go} ask={() => setAssistant(true)}/>
    {isSettings(page) ? <SettingsPage section={page} prefs={prefs} select={go}/> :
      page === 'Dashboard' ? <Suspense fallback={<p role="status">Loading dashboard…</p>}><Dashboard go={go}/></Suspense> :
      page === 'Staff' ? <Suspense fallback={<p role="status">Loading staff…</p>}><Staff hasOrder={order.count > 0}/></Suspense> :
      page === 'Books' ? <Suspense fallback={<p role="status">Loading books…</p>}>
        <Books key={books.editor} mark={books.mark} block={books.block}/>
      </Suspense> :
      page === 'Activity log' ? <Suspense fallback={<p role="status">Loading activity…</p>}><Activity/></Suspense> :
      page === 'Inventory management' ? <Suspense fallback={<p role="status">Loading inventory…</p>}><Materials settings={prefs.current}/></Suspense> :
      page === 'Night close' ? <NightClose/> :
      page === 'Sales' ? <Sales/> :
      Workspace ? <Workspace openRecipes={() => go('Recipes')} openBatch={openBatch} startProductId={startProductId} menu={menu} enabled={enabled} settings={settings}
        openMaterial={(code: string) => go('Inventory management', { task: 'inventory', text: 'Show material ' + code })}/> :
      <main className={mobileCart ? 'counter show-cart' : 'counter'}>
        <Menu order={order} enabled={enabled} settings={settings} showCart={() => setMobileCart(true)} filters={filters}/>
        <Cart order={order} enabled={enabled} back={() => setMobileCart(false)}/>
      </main>}
    {assistant && <Assistant launch={launch} close={() => setAssistant(false)} openSettings={settings}/>}
    <CheckoutDialogs order={order} close={closePayment}/>
  </PromptRoute.Provider>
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
