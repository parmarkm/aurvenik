import { AISettingsButton } from '../AISettingsButton'
import { batchWorkspace } from './workspace'
import { usePermission, useStaff } from '../StaffGate'
import { useEffect, useRef, useState } from 'react'
import { PackagePlus, Plus, RefreshCw, Sparkles } from 'lucide-react'
import type { BatchBook, BatchPlan } from '../../shared/batches'
import { planCode } from '../../shared/planCode'
import type { Recipe } from '../../shared/recipes'
import { getBatches, getRecipes } from '../api'
import type { MenuState } from '../products/useMenu'
import { useComposer } from '../PromptRoute'
import { BatchPrompt } from './BatchPrompt'
import { available, displayDate, planNumber, type Suggestion } from './model'
import { Purchase } from './Purchase'
import { usePurchase } from './usePurchase'
import { Planner, RecipeSetup } from './Planner'
import { Ticket } from './Ticket'
import { useTicket } from './useTicket'
import { WasteQueue } from './WasteDetails'
import { ReplenishmentQueue } from './Replenishments'
import { Plans } from './Plans'
import { useSave } from './save'
import './batches.css'

type Props = {
  menu: MenuState; enabled: boolean; settings: () => void; openRecipes?: () => void; startProductId?: string
}

function useBook(menu: MenuState) {
  const production = usePermission('production')
  const [book, set] = useState<BatchBook & { recipes: Recipe[] }>()
  const [failed, fail] = useState(false)
  const [request, load] = useState(0)
  useEffect(() => {
    let active = true
    Promise.all([getBatches(), production ? getRecipes() : []]).then(([result, recipes]) => {
      if (active) set({ ...result, recipes })
    }).catch(() => { if (active) fail(true) })
    return () => { active = false }
  }, [request, production])
  function refresh() {
    set(undefined)
    fail(false)
    load(n => n + 1)
    void menu.refresh()
  }
  function label(number: number, job: NonNullable<BatchPlan['labelJob']>) {
    set(state => state && { ...state, plans: state.plans.map(plan => plan.number === number ? { ...plan, labelJob: job } : plan) })
  }
  const data = book && { menu: menu.data, recipes: book.recipes, today: book.today }
  return { book, data, label, failed: failed || menu.failed, refresh, loading: menu.loading || (!book && !failed) }
}

function savedNotice(plan: BatchPlan) {
  return plan.purchase ? plan.name + ' · ' + plan.quantity + ' received at outlet · ' + planCode(plan.number)
    : planNumber(plan.number) + ' saved. Open the plan to set a ready time or confirm output.'
}

function usePlanner(menu: MenuState, startProductId?: string) {
  const [ai, show] = useComposer('batch')
  const [editor, edit] = useState<{ suggestion?: Suggestion; startProductId?: string } | undefined>(
    () => startProductId ? { startProductId } : undefined,
  )
  const [message, notify] = useState('')
  const state = useBook(menu)
  function done(plan?: BatchPlan) {
    edit(undefined)
    notify(plan ? savedNotice(plan) : '')
    if (plan) state.refresh()
  }
  const save = useSave(done)
  function reset() {
    show(false)
    notify('')
    save.warn('')
  }
  const purchase = usePurchase(state.data, done, reset)
  function open(suggestion?: Suggestion) {
    reset()
    edit({ suggestion })
  }
  return { ...state, purchase, reset, message, ai, show, editor, open, close: () => edit(undefined), save }
}

type Controls = ReturnType<typeof usePlanner>

function Heading({ state }: { state: Controls }) {
  const { data, loading, failed, save, ai, show, reset, refresh, open } = state
  const produce = usePermission('production')
  const receive = usePermission('receive')
  const { title, description } = batchWorkspace(useStaff().user?.role)
  const blocked = loading || failed || !!save.pending || state.purchase.busy
  const canPlan = produce && !!data && available(data).length > 0
  return <div className="batch-heading">
    <div><h1>{title}</h1><p>{description}</p></div>
    <button className="secondary" onClick={() => { reset(); refresh() }} aria-label="Refresh batches" disabled={loading || save.busy}>
      <RefreshCw size={17} className={loading ? 'animate-spin' : ''}/>
    </button>
    <button className="order-toggle" aria-expanded={ai} onClick={() => show(!ai)}
      disabled={blocked || (!canPlan && !receive && !state.book?.plans.length)}>
      <Sparkles size={17}/>Batch AI
    </button>
    {receive && <button className="secondary purchase-button" disabled={blocked || !!state.purchase.pending}
      onClick={() => state.purchase.open()}><PackagePlus size={18}/>Receive resale product</button>}
    {produce && <button className="primary" onClick={() => open()} disabled={blocked || !canPlan}><Plus size={18}/>Plan batch</button>}
  </div>
}

function Recovery({ save }: { save: Controls['save'] }) {
  const { pending, busy, send, error } = save
  return <>
    {error && <p className="batch-error" role="alert">{error}</p>}
    {pending && <div className="batch-recovery">
      <p>Retry the unconfirmed plan for {pending.quantity} packets on {displayDate(pending.manufactured)}
        {' '}before starting another.</p>
      <button className="primary" onClick={() => send(pending)} disabled={busy}>{busy ? 'Saving…' : 'Retry save'}</button>
    </div>}
  </>
}

function Content({ state, enabled, settings, openRecipes }: Props & { state: Controls }) {
  const { loading, failed, data, book, ai, open, editor, save, close } = state
  const produce = usePermission('production')
  const { ticket, target, view, lookup, refresh } = useTicket(state)
  const queue = useRef<HTMLElement>(null)
  if (loading) return <p role="status">Loading plans…</p>
  if (failed || !book || !data) return <p role="alert">Could not load plans. Check the connection and refresh.</p>
  return <>
    {produce && !available(data).length && <RecipeSetup openRecipes={openRecipes}/>}
    {ai && !save.pending && (enabled ? <BatchPrompt showProducts={() => { state.reset(); state.refresh() }}
      lookup={lookup} plans={book.plans} showQueue={() => queue.current?.focus()}
      data={data} open={produce ? open : undefined} purchase={state.purchase}/> : <div className="order-ai setup-ai">
      <p>Enable AI to describe a batch.</p><AISettingsButton open={settings}/>
    </div>)}
    <ReplenishmentQueue plans={book.plans} today={book.today} open={plan => view({ number: plan.number, section: 'Requests' })}/>
    <WasteQueue anchor={queue} plans={book.plans} open={plan => view({ number: plan.number, section: 'Waste', pendingOnly: true })}/>
    <Plans plans={book.plans} today={book.today} open={plan => view({ number: plan.number })}/>
    {ticket && target && <Ticket key={ticket.number} plan={ticket} target={target}
      onLabel={job => state.label(ticket.number, job)} stock={data.menu.stock?.[ticket.productId]} today={book.today}
      select={section => view({ number: ticket.number, section })} saved={refresh} close={() => view(undefined)}/>}
    {produce && editor && !save.pending && <Planner data={data} {...editor} openRecipes={openRecipes}
      save={save.send} close={close} saving={save.busy}/>}
  </>
}

export function Batches(props: Props) {
  const state = usePlanner(props.menu, props.startProductId)
  return <main className="workspace-scroll"><div className="workspace-page batches-page">
    <Heading state={state}/>
    {state.message && !state.loading && <p role="status">{state.message}</p>}
    <Recovery save={state.save}/>
    <Purchase state={state.purchase}/>
    <Content {...props} state={state}/>
  </div></main>
}
