import { useRef, useState } from 'react'
import { RefreshCw, Sparkles } from 'lucide-react'
import { materialReceiptPrompt } from '../../shared/materials'
import { inventoryPrompt, type InventoryView } from '../../shared/inventory'
import { Prompt } from '../Prompt'
import { useComposer } from '../PromptRoute'
import { usePermission } from '../StaffGate'
import { MaterialBalances } from './MaterialBalances'
import { MaterialHistory } from './MaterialHistory'
import { ReviewInventory } from './ReviewInventory'
import { materialQuantity, resolveDraft, type Draft, type OpenDraft } from './stockAction'
import { useInventoryChange } from './useInventory'

type Props = { receive: (text: string) => void; view: InventoryView; refresh: () => void; saved: (result: InventoryView) => void }
type Change = ReturnType<typeof useInventoryChange>

function Recovery({ pending, busy, save }: Change) {
  if (!pending) return null
  const label = 'name' in pending ? pending.name + ' · ' + materialQuantity(pending.quantity, pending.kind) :
    pending.action === 'approve' ? 'Approval' : 'Rejection'
  return <div className="workspace-error workspace-stack" role="alert">
    <strong>{label} · Save unconfirmed</strong>
    <button className="secondary" disabled={busy} onClick={() => void save(pending)}>
      {busy ? 'Saving…' : 'Retry inventory change'}
    </button>
  </div>
}

function Instructions({ open, show, receive }: Pick<Props, 'receive'> & { open: OpenDraft; show: (history: boolean) => void }) {
  const [text, change] = useState('')
  const [invalid, warn] = useState(false)
  function submit(value: string) {
    if (materialReceiptPrompt(value)) {
      warn(false)
      return receive(value)
    }
    const intent = inventoryPrompt(value)
    warn(!intent)
    if (intent?.action === 'show') show(/history/i.test(value))
    else if (intent) open(intent)
  }
  return <div className="order-ai">
    <Prompt task="inventory" label="Inventory instructions" placeholder="Count 500 g of Flour because shift check"
      value={text} change={change} busy={false} submit={submit} action="Review request"/>
    {invalid && <p role="alert">Check the material name, unit and reason.</p>}
    <p>Try “Receive 500 g of Flour”, “Count 500 g of Flour because shift check” or “Dispose 2 units of Bread bag because torn”.</p>
  </div>
}

function Toolbar({ refresh, visible, toggle }: { refresh: () => void; visible: boolean; toggle: () => void }) {
  return <header className="material-line">
    <h2>Inventory</h2>
    <div className="material-tools">
      <button className="secondary" onClick={refresh} aria-label="Refresh inventory"><RefreshCw size={17}/></button>
      <button className="order-toggle" onClick={toggle} aria-expanded={visible}>
        <Sparkles size={17}/>Inventory prompt
      </button>
    </div>
  </header>
}

function useReview({ view, saved }: Props) {
  const admin = usePermission('admin')
  const [draft, edit] = useState<Draft>()
  const [error, warn] = useState('')
  const change = useInventoryChange(saved)
  const open: OpenDraft = intent => {
    if (change.pending) return warn('Retry the previous inventory change before starting another.')
    const result = resolveDraft(view, admin, intent)
    if (typeof result === 'string') return warn(result)
    warn('')
    edit(result)
  }
  return { draft, open, admin, error, change, close: () => edit(undefined) }
}

export function Inventory(props: Props) {
  const [visible, show] = useComposer('inventory')
  const { view, refresh } = props
  const { draft, open, admin, error, change, close } = useReview(props)
  const history = useRef<HTMLDetailsElement>(null)
  const stock = useRef<HTMLElement>(null)
  function reveal(past: boolean) {
    if (history.current) history.current.open = past
    const target = past ? history.current : stock.current
    target?.scrollIntoView({ block: 'start' })
  }
  return <section className="workspace-stack material-stock" ref={stock}>
    <Toolbar refresh={refresh} visible={visible} toggle={() => show(!visible)}/>
    {visible && <Instructions receive={props.receive} open={open} show={reveal}/>}
    {change.message && <p role="status" className="workspace-status">{change.message}</p>}
    {(error || change.error) && <p role="alert" className="workspace-error">{error || change.error}</p>}
    {change.pending ? <Recovery {...change}/> : <MaterialBalances view={view} admin={admin} open={open}/>}
    <details className="workspace-card" ref={history}>
      <summary className="workspace-disclosure">Material history</summary>
      <MaterialHistory view={view}/>
    </details>
    {draft && <ReviewInventory draft={draft} revision={view.revision} busy={change.busy} close={close}
      save={input => void change.save(input).then(close)}/>}
  </section>
}
