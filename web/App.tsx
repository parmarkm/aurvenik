import { billReviewPrompt } from '../shared/readinessPrompt'
import { sandboxReference } from './upiSandbox/location'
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
import { useOrder, type Order } from './order'
import { Sales } from './Sales'
import { Assistant } from './Assistant'
import { CheckoutDialogs } from './Payment'
import { CustomerSession, useCustomerRequest } from './customerOrder'

const Materials = lazy(() => import('./materials/Materials').then(module => ({ default: module.Materials })))
const Books = lazy(() => import('./books/Books'))
const Activity = lazy(() => import('./activity/Activity'))
const Dashboard = lazy(() => import('./dashboard/Dashboard').then(module => ({ default: module.Dashboard })))
const Staff = lazy(() => import('./staff/Staff').then(module => ({ default: module.Staff })))

function useNavigation(prefs: Preferences, books: ReturnType<typeof useBooksGuard>) {
  const [startProductId, chooseBatch] = useState<string>()
  const session = useStaff()
  const role = session.user?.role
  const sandbox = role === 'admin' && !!sandboxReference()
  const [pending, queue] = useState<Request | undefined>(() => sandbox
    ? { task: 'general', text: 'Open sandbox UPI simulator' } : undefined)
  const [page, setPage] = useState<Page>(sandbox ? 'general' : staffPage(role, 'Point of sale') ? 'Point of sale' : 'Batches')
  const [mobileCart, setMobileCart] = useState(false)
  const title = page === 'Batches' ? batchWorkspace(role, session.scope).title : isSettings(page) ? 'Settings'
    : page === 'Night close' && role === 'executive-chef' ? 'Stock shortages' : page
  useEffect(() => { document.title = 'Aurvenik · ' + title }, [title])
  function go(next: Page, request?: Request) {
    if (!staffPage(role, next, session)) return
    if (page === 'Books' && next === page && request && billReviewPrompt(request.text) && books.previewSale.current) {
      if (!books.busy) books.previewSale.current()
      return true
    }
    if (!books.leave()) return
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

type Navigation = ReturnType<typeof useNavigation>
type CounterProps = {
  order: Order
  filters: ReturnType<typeof useMenuFilters>
  settings: () => void
  pos: () => void
  enabled: boolean
  navigation: Pick<Navigation, 'mobileCart' | 'setMobileCart'>
}

function Counter({ order, filters, settings, pos, enabled, navigation }: CounterProps) {
  const { mobileCart, setMobileCart } = navigation
  return <main className={mobileCart ? 'counter show-cart' : 'counter'}>
    <Menu order={order} enabled={enabled} settings={settings} showCart={() => setMobileCart(true)} filters={filters}/>
    <Cart pos={pos} order={order} enabled={enabled} back={() => setMobileCart(false)}/>
  </main>
}

type WorkspaceProps = Pick<CounterProps, 'order' | 'filters' | 'settings'> & {
  navigation: Navigation
  menu: MenuState
  prefs: Preferences
  books: ReturnType<typeof useBooksGuard>
}

function Workspace({ navigation, menu, prefs, books, order, filters, settings }: WorkspaceProps) {
  const { page, go, openBatch, startProductId } = navigation
  if (isSettings(page)) return <SettingsPage section={page} prefs={prefs} select={go}/>
  if (page === 'Dashboard') return <Suspense fallback={<p role="status">Loading dashboard…</p>}><Dashboard go={go}/></Suspense>
  if (page === 'Staff') return <Suspense fallback={<p role="status">Loading staff…</p>}><Staff hasOrder={order.count > 0}/></Suspense>
  if (page === 'Books') return <Suspense fallback={<p role="status">Loading books…</p>}>
    <Books key={books.editor} mark={books.mark} block={books.block} previewSale={books.previewSale} cart={order.lines}/>
  </Suspense>
  if (page === 'Activity log') return <Suspense fallback={<p role="status">Loading activity…</p>}><Activity/></Suspense>
  if (page === 'Inventory management') return <Suspense fallback={<p role="status">Loading inventory…</p>}>
    <Materials settings={prefs.current}/>
  </Suspense>
  if (page === 'Night close') return <NightClose/>
  if (page === 'Sales') return <Sales/>
  const enabled = prefs.current.ai.enabled
  if (page === 'Point of sale') return <Counter navigation={navigation} order={order}
    pos={() => { if (go('general')) prefs.pos?.show(true) }}
    enabled={enabled} settings={settings} filters={filters}/>
  const Editor = workspaces[page]
  return <Editor openRecipes={() => go('Recipes')} openBatch={openBatch} startProductId={startProductId}
    menu={menu} enabled={enabled} settings={settings}
    openMaterial={(code: string) => go('Inventory management', { task: 'inventory', text: 'Show material ' + code })}/>
}

function useAssistant(go: Navigation['go']) {
  const [assistant, setAssistant] = useState(false)
  const customerRequest = useCustomerRequest()
  function launch(request: Request) {
    const open = request.task === 'order' ? customerRequest(request.text) : undefined
    if (!go(destination[request.task], open ? undefined : request)) return
    setAssistant(false)
    open?.()
  }
  return { assistant, setAssistant, launch }
}

function Session({ menu }: { menu: MenuState }) {
  const prefs = useSettings()
  const books = useBooksGuard()
  const navigation = useNavigation(prefs, books)
  const { page, go, route } = navigation
  const { assistant, setAssistant, launch } = useAssistant(go)
  const filters = useMenuFilters()
  const order = useOrder(prefs.current.general.defaultService, menu)
  useSwitchGuard(order, prefs, books.pending)
  const settings = () => go('ai')
  const closePayment = () => { if (order.receipt) go('Point of sale'); order.cancel() }

  return <PromptRoute.Provider value={route}>
    <Header blocked={books.busy} count={order.count} logo={prefs.current.branding.primaryLogo}
      page={page} go={go} ask={() => setAssistant(true)}/>
    <Workspace navigation={navigation} menu={menu} prefs={prefs} books={books}
      order={order} filters={filters} settings={settings}/>
    {assistant && <Assistant launch={launch} close={() => setAssistant(false)} openSettings={settings}/>}
    <CheckoutDialogs order={order} close={closePayment}/>
  </PromptRoute.Provider>
}

export function App() {
  const { data, ...controls } = useMenu()
  if (data) return <CustomerSession><Session menu={{ ...controls, data }}/></CustomerSession>
  return <main className="m-auto text-center">
    {controls.failed ? <>
      <p role="alert">Could not load the menu. Check the local server.</p>
      <button className="primary mx-auto mt-4" disabled={controls.loading} onClick={controls.refresh}>Try again</button>
    </> : <p role="status">Loading the menu…</p>}
  </main>
}
