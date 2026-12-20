import { useDuty } from '../StaffGate'
import { useState } from 'react'
import { ArrowDownToLine, Bell, Building2, ChartSpline, ClipboardList, History, Layers3, Plus, ReceiptText, RefreshCw, Sparkles } from 'lucide-react'
import { Prompt } from '../Prompt'
import { useComposer } from '../PromptRoute'
import type { Page, Workspace } from './useStockWorkspace'

function Instructions({ submit }: Pick<Workspace, 'submit'>) {
  const [text, change] = useState('')
  return <div className="order-ai">
    <Prompt task="inventory" label="Inventory instructions" placeholder="Show stock of Wheat flour"
      value={text} change={change} busy={false} submit={submit} action="Review request"/>
    <p>Try “What will run out?”, “Show forecast for Wheat flour” or “Draft indent from forecast”.</p>
  </div>
}

const sections = [
  ['stock', 'Material stock', Layers3], ['purchasing', 'Purchasing', ClipboardList], ['bills', 'Purchase bills', ReceiptText],
  ['suppliers', 'Suppliers', Building2], ['prices', 'Price movement', ChartSpline], ['history', 'History', History],
] as const

function Tabs({ page, go }: { page: Page; go: (page: Page) => void }) {
  return <nav className="stock-tabs" aria-label="Inventory management">
    {sections.map(([id, label, Icon]) =>
      <button key={id} aria-pressed={id === page} onClick={() => go(id)}><Icon size={17}/>{label}</button>)}
  </nav>
}

function StockBell({ nav, count }: { nav: Workspace; count?: number }) {
  return <button className="secondary stock-bell" aria-label="Stock alerts" aria-pressed={nav.page === 'alerts'}
    onClick={() => nav.alerts({ filter: 'attention' })}>
    <Bell size={17}/>Stock alerts{count !== undefined && <span data-active={!!count}>{count}</span>}
  </button>
}

function ReceiveMaterials({ nav }: { nav: Workspace }) {
  if (!useDuty('materialReceipt')) return null
  return <button className="primary" onClick={() => nav.delivery.open()}>
    <ArrowDownToLine size={17}/>Receive materials
  </button>
}

export function MaterialToolbar({ nav, refresh, count }: { count?: number; nav: Workspace; refresh: () => void }) {
  const [visible, show] = useComposer('inventory')
  return <>
    <header className="material-line stock-heading">
      <div><h1>Inventory management</h1><p>Ingredients, packaging and supplier purchases</p></div>
      <div className="material-tools">
        <StockBell nav={nav} count={count}/>
        <button className="secondary" onClick={() => nav.edit({ kind: 'ingredient', name: '' })}><Plus size={17}/>Add material</button>
        <ReceiveMaterials nav={nav}/>
      </div>
    </header>
    <div className="material-line stock-navigation">
      <Tabs page={nav.page} go={nav.go}/>
      <div className="material-tools">
        <button className="secondary" onClick={refresh} aria-label="Refresh inventory"><RefreshCw size={16}/></button>
        <button className="order-toggle" onClick={() => show(!visible)} aria-expanded={visible}>
          <Sparkles size={17}/>Inventory prompt
        </button>
      </div>
    </div>
    {visible && <Instructions submit={nav.submit}/>}
  </>
}
