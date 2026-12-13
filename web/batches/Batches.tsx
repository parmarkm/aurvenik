import { usePermission } from '../StaffGate'
import { useEffect, useState } from 'react'
import { Plus, RefreshCw, Sparkles } from 'lucide-react'
import type { BatchBook, BatchPlan } from '../../shared/batches'
import type { Recipe } from '../../shared/recipes'
import { getBatches, getRecipes } from '../api'
import type { MenuState } from '../products/useMenu'
import { useComposer } from '../PromptRoute'
import { BatchPrompt } from './BatchPrompt'
import { available, displayDate, planNumber, type Suggestion } from './model'
import { Planner } from './Planner'
import { Ticket } from './Ticket'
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
    notify(plan ? planNumber(plan.number) + ' saved. Open it to scan the barcode or print the plan.' : '')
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
  const disabled = !data || !available(data).length || loading || failed || !!save.pending
  return <div className="batch-heading">
    <div><h1>Batches</h1><p>Packet plans and recipe details</p></div>
    <button className="secondary" onClick={reload} aria-label="Refresh batches" disabled={loading || save.busy}>
      <RefreshCw size={17} className={loading ? 'animate-spin' : ''}/>
    </button>
    <button className="order-toggle" aria-expanded={ai} onClick={() => show(!ai)} disabled={disabled}>
      <Sparkles size={17}/>Batch AI
    </button>
    {produce && <button className="primary" onClick={() => open()} disabled={disabled}><Plus size={18}/>Plan batch</button>}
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

function Content({ state, enabled, settings }: Props & { state: Controls }) {
  const { loading, failed, data, book, ai, open, editor, save, close } = state
  const produce = usePermission('production')
  const [ticket, view] = useState<BatchPlan>()
  const [initial, prefill] = useState<number>()
  const [receiving, prefillReceipt] = useState<number>()
  const [replenish, prefillRequest] = useState<number>()
  const [waste, prefillWaste] = useState<number>()
  const [readyAt, prefillReadyAt] = useState<string>()
  function lookup(number: number, quantity?: number, receipt?: number, request?: number, waste?: number, readyAt?: string) {
    const plan = book?.plans.find(item => item.number === number)
    if (plan) { prefill(quantity); prefillReceipt(receipt); prefillRequest(request); prefillWaste(waste); prefillReadyAt(readyAt); view(plan) }
    return !!plan
  }
  if (loading) return <p role="status">Loading plans…</p>
  if (failed || !book || !data) return <p role="alert">Could not load plans. Check the connection and refresh.</p>
  return <>
    {!available(data).length && <p>Add a recipe to an available menu item to start planning.</p>}
    {ai && !save.pending && (enabled ? <BatchPrompt lookup={lookup} data={data} open={produce ? open : undefined}/> : <div className="order-ai setup-ai">
      <p>Enable AI to describe a batch.</p><button className="secondary" onClick={settings}>AI settings</button>
    </div>)}
    <ReplenishmentQueue plans={book.plans} today={book.today} open={plan => lookup(plan.number)}/>
    <WasteQueue plans={book.plans} open={plan => lookup(plan.number)}/>
    <Plans plans={book.plans} open={plan => lookup(plan.number)}/>
    {ticket && <Ticket key={ticket.number} plan={book.plans.find(plan => plan.number === ticket.number) ?? ticket} refresh={state.refresh} initial={initial} receiving={receiving} replenish={replenish} waste={waste} readyAt={readyAt}
      saved={plan => { view(plan); state.refresh() }} close={() => view(undefined)}/>}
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
