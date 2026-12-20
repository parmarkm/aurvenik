import { useMemo, useState } from 'react'
import { findMaterial } from '../../shared/materialCatalog'
import type { MaterialBook } from '../api'
import { useDuty, usePermission } from '../StaffGate'
import type { Settings } from '../../shared/settings'
import { SiteStock } from '../supply'
import { Alerts } from './alerts/Alerts'
import { useLiveUpdates } from '../useLiveUpdates'
import { PurchaseDialogs, PurchasePanels } from './PurchasePanels'
import { usePurchasing, type Purchasing } from './usePurchasing'
import { PurchaseRecovery } from './PurchaseRecovery'
import { PendingReports } from './MaterialBalances'
import { MaterialDetail } from './MaterialDetail'
import { MaterialEditor } from './MaterialEditor'
import { MaterialIssueForm } from './MaterialIssueForm'
import { MaterialReceiptForm } from './MaterialReceiptForm'
import { MaterialHistory } from './MaterialHistory'
import { MaterialToolbar } from './MaterialToolbar'
import { ReviewInventory } from './ReviewInventory'
import { materialQuantity, resolveDraft, type Draft, type OpenDraft } from './stockAction'
import { stockRows, stockLots, type StockLot } from './stockBook'
import { StockTable } from './StockTable'
import { StockSummary } from './StockSummary'
import { useInventoryChange } from './useInventory'
import { useStockWorkspace, type Workspace } from './useStockWorkspace'

type Props = { settings: Settings; book: MaterialBook; refresh: () => void }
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

function useReview({ book: { view, items }, refresh }: Props) {
  const reviewStock = usePermission('reviewStock')
  const [review, edit] = useState<{ draft: Draft; revision: string; sites?: MaterialBook['view']['lots'] }>()
  const [error, warn] = useState('')
  const change = useInventoryChange(refresh)
  const open: OpenDraft = intent => {
    if (change.pending) return warn('Retry the previous inventory change before starting another.')
    const item = findMaterial(items, intent.kind, intent.name)
    const result = resolveDraft(view, reviewStock, item ? { ...intent, name: item.name } : intent)
    if (typeof result === 'string') return warn(result)
    warn('')
    const sites = view.lots?.filter(row => item && row.code === item.code && row.remaining > 0)
    edit({ draft: result, revision: view.revision, sites })
  }
  return { review, open, reviewStock, error, change, close: () => edit(undefined) }
}

function Section({ book, refresh, nav, open, lots, settings, save }: Props & { save: Purchasing['save']; nav: Workspace; open: OpenDraft; lots: StockLot[] }) {
  const rows = useMemo(() => stockRows(book), [book])
  if (nav.target.supply) return <SiteStock key={nav.target.key} request={nav.target.supply} refresh={refresh}/>
  if (nav.page === 'alerts') return <Alerts key={nav.target.key} book={book} nav={nav} refresh={refresh}/>
  if (nav.page !== 'stock' && nav.page !== 'history') {
    return <PurchasePanels book={book} settings={settings} refresh={refresh} nav={nav} save={save}/>
  }
  if (nav.page === 'history') return <section className="workspace-card">
    <h2>Material history</h2><MaterialHistory view={book.view} lots={lots}/>
  </section>
  const row = rows.find(row => row.item.code === nav.code)
  if (row) return <MaterialDetail row={row} key={row.item.code} lots={lots} view={book.view} nav={nav} open={open}/>
  return <>
    <StockSummary rows={rows} lots={lots} query={nav.query} update={nav.update}/>
    <StockTable rows={rows} query={nav.query} update={nav.update} select={nav.view}/>
  </>
}

export function Inventory(props: Props) {
  const canReceive = useDuty('materialReceipt')
  const { book: { view, items }, refresh } = props
  const { review, open, reviewStock, error, change, close } = useReview(props)
  const lots = useMemo(() => stockLots(props.book), [props.book])
  const nav = useStockWorkspace(props.book, refresh, open)
  const purchase = usePurchasing(refresh)
  useLiveUpdates(refresh, !nav.target.supply && (nav.page === 'stock' || nav.page === 'alerts'))
  return <section className="workspace-stack material-stock">
    <MaterialToolbar nav={nav} refresh={refresh} count={props.book.forecast?.alerts}/>
    {nav.message && <p role="status" className="workspace-status">{nav.message}</p>}
    {change.message && <p role="status" className="workspace-status">{change.message}</p>}
    {(error || change.error) && <p role="alert" className="workspace-error">{error || change.error}</p>}
    {change.pending ? <Recovery {...change}/> : <PendingReports lots={lots} view={view} reviewStock={reviewStock} open={open}/>}
    <PurchaseRecovery {...purchase}/>
    <Section {...props} save={purchase.save} lots={lots} nav={nav} open={open}/>
    <PurchaseDialogs book={props.book} save={purchase.save} nav={nav}/>
    {nav.issue && <MaterialIssueForm draft={nav.issue} view={view} close={nav.closeIssue} saved={nav.issued}/>}
    {canReceive && <MaterialReceiptForm form={nav.delivery}/>}
    {nav.editor && <MaterialEditor items={items} draft={nav.editor} close={() => nav.edit(undefined)} saved={nav.saved}/>}
    {review && <ReviewInventory {...review} lots={lots} busy={change.busy} close={close}
      save={input => void change.save(input).then(close)}/>}
  </section>
}
