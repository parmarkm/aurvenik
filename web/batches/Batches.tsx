import { AISettingsButton } from '../AISettingsButton'
import { usePermission } from '../StaffGate'
import { useEffect, useRef, useState } from 'react'
import { Plus, RefreshCw, Sparkles } from 'lucide-react'
import type { BatchBook, BatchPlan } from '../../shared/batches'
import type { Recipe } from '../../shared/recipes'
import { getBatches, getRecipes } from '../api'
import type { MenuState } from '../products/useMenu'
import { useComposer } from '../PromptRoute'
import { BatchPrompt } from './BatchPrompt'
import { available, displayDate, planNumber, type Suggestion } from './model'
import { Planner } from './Planner'
import { Ticket, type TicketTarget } from './Ticket'
import { WasteQueue } from './WasteDetails'
import { ReplenishmentQueue } from './Replenishments'
import { Plans } from './Plans'
import { useSave } from './save'
import './batches.css'

type Props = { menu: MenuState; enabled: boolean; settings: () => void }

function useBook(menu: MenuState) {
  const [book, set] = useState<BatchBook & { recipes: Recipe[] }>()
  const [failed, fail] = useState(false)
  const [request, load] = useState(0)
  useEffect(() => {
    let active = true
    Promise.all([getBatches(), getRecipes()]).then(([result, recipes]) => {
      if (active) set({ ...result, recipes })
    }).catch(() => { if (active) fail(true) })
    return () => { active = false }
  }, [request])
  function refresh() {
    set(undefined)
    fail(false)
    load(n => n + 1)
    void menu.refresh()
  }
  const data = book && { menu: menu.data, recipes: book.recipes, today: book.today }
  return { book, data, failed: failed || menu.failed, refresh, loading: menu.loading || (!book && !failed) }
}

function usePlanner(menu: MenuState) {
  const [ai, show] = useComposer('batch')
  const [editor, edit] = useState<{ suggestion?: Suggestion }>()
  const [message, notify] = useState('')
  const state = useBook(menu)
  function done(plan?: BatchPlan) {
    edit(undefined)
    notify(plan ? planNumber(plan.number) + ' saved. Open the plan to set a ready time or confirm output.' : '')
    if (plan) state.refresh()
  }
  const save = useSave(done)
  function open(suggestion?: Suggestion) {
    show(false)
    notify('')
    save.warn('')
    edit({ suggestion })
  }
  function reload() {
    show(false)
    notify('')
    save.warn('')
    state.refresh()
  }
  return { ...state, reload, message, ai, show, editor, open, close: () => edit(undefined), save }
}

type Controls = ReturnType<typeof usePlanner>

function Heading({ state }: { state: Controls }) {
  const { data, loading, failed, save, ai, show, reload, open } = state
  const produce = usePermission('production')
  const blocked = loading || failed || !!save.pending
  const canPlan = produce && !!data && available(data).length > 0
  return <div className="batch-heading">
    <div><h1>Batches</h1><p>Production, outlet transfers and waste</p></div>
    <button className="secondary" onClick={reload} aria-label="Refresh batches" disabled={loading || save.busy}>
      <RefreshCw size={17} className={loading ? 'animate-spin' : ''}/>
    </button>
    <button className="order-toggle" aria-expanded={ai} onClick={() => show(!ai)}
      disabled={blocked || (!canPlan && !state.book?.plans.length)}>
      <Sparkles size={17}/>Batch AI
    </button>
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

function useTicket({ book, refresh: reload }: Controls) {
  const [target, view] = useState<TicketTarget>()
  const ticket = book?.plans.find(plan => plan.number === target?.number)
  function lookup(next: TicketTarget) {
    const plan = book?.plans.find(item => item.number === next.number)
    if (!plan) return 'No plan with this number. Check the saved plans and refresh.'
    if (!plan.output && (next.dispatching || next.receiving || next.replenish || next.waste)) {
      return 'The chef must confirm actual output before stock can move or be reported as waste.'
    }
    if (plan.output && (next.quantity || next.readyAt)) return 'The chef already confirmed output for this batch.'
    if (next.startQuantity && plan.production) return 'This batch has already started. Only its ready time can change.'
    if (next.startQuantity && next.startQuantity > plan.quantity) return 'Start no more than the planned quantity.'
    view(next)
  }
  function refresh() {
    if (target) view({ number: target.number, section: target.section })
    reload()
  }
  return { ticket, target, view, lookup, refresh }
}

function Content({ state, enabled, settings }: Props & { state: Controls }) {
  const { loading, failed, data, book, ai, open, editor, save, close } = state
  const produce = usePermission('production')
  const { ticket, target, view, lookup, refresh } = useTicket(state)
  const queue = useRef<HTMLElement>(null)
  if (loading) return <p role="status">Loading plans…</p>
  if (failed || !book || !data) return <p role="alert">Could not load plans. Check the connection and refresh.</p>
  return <>
    {produce && !available(data).length && <p>Add a recipe to an available menu item to start planning.</p>}
    {ai && !save.pending && (enabled ? <BatchPrompt lookup={lookup} plans={book.plans} showQueue={() => queue.current?.focus()}
      data={data} open={produce ? open : undefined}/> : <div className="order-ai setup-ai">
      <p>Enable AI to describe a batch.</p><AISettingsButton open={settings}/>
    </div>)}
    <ReplenishmentQueue plans={book.plans} today={book.today} open={plan => view({ number: plan.number, section: 'Requests' })}/>
    <WasteQueue anchor={queue} plans={book.plans} open={plan => view({ number: plan.number, section: 'Waste', pendingOnly: true })}/>
    <Plans plans={book.plans} open={plan => view({ number: plan.number })}/>
    {ticket && target && <Ticket key={ticket.number} plan={ticket} target={target}
      stock={data.menu.stock?.[ticket.productId]} today={book.today}
      select={section => view({ number: ticket.number, section })} saved={refresh} close={() => view(undefined)}/>}
    {editor && <Planner data={data} suggestion={editor.suggestion} save={save.send} close={close} saving={save.busy}/>}
  </>
}

export function Batches(props: Props) {
  const state = usePlanner(props.menu)
  return <main className="workspace-scroll"><div className="workspace-page batches-page">
    <Heading state={state}/>
    {state.message && !state.loading && <p role="status">{state.message}</p>}
    <Recovery save={state.save}/>
    <Content {...props} state={state}/>
  </div></main>
}
