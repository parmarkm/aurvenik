import { useMemo, useState } from 'react'
import { Plus, ReceiptText } from 'lucide-react'
import type { InventoryView } from '../../../shared/inventory'
import type { MaterialBill } from '../../../shared/materialBills'
import type { MaterialItem } from '../../../shared/materialCatalog'
import type { MaterialSettlement } from '../../../shared/materialSettlement'
import { accountFor, accountsFor } from './accounts'
import { BillAccountDialog } from './BillAccountDialog'
import { BillRegister } from './BillRegister'
import { type Target } from './billDraft'
import { ReceiveBill } from './ReceiveBill'
import { pendingPurchaseBill } from './pending'
import { needsBill, selectBill } from './billSearch'
import type { Action } from './settlementDraft'
import { pendingSettlement } from './settlementRecovery'
import './bills.css'

type Props = {
  items: MaterialItem[]; bills: MaterialBill[]; settlements: MaterialSettlement[]
  view: InventoryView; target?: Target; saved: (bill: MaterialBill) => void
}
type Dialog = 'new' | { bill: MaterialBill; action?: Action }

function recovery(bills: MaterialBill[]) {
  const pending = pendingSettlement()
  const bill = pending && bills.find(row => row.operationId === pending.billId)
  if (bill) return { bill, action: pending.action }
}

function initialDialog({ target, bills }: Props): Dialog | undefined {
  if (pendingPurchaseBill()) return 'new'
  const resume = recovery(bills)
  if (resume) return resume
  if (target?.action === 'new') return 'new'
  const bill = selectBill(bills, target)
  if (!bill) return
  const action = target?.action
  return { bill, action: action === 'payment' || action === 'credit' || action === 'return' ? action : undefined }
}

function Header({ bills, target, open }: Pick<Props, 'bills' | 'target'> & { open: (dialog: Dialog) => void }) {
  const resume = recovery(bills)
  return <>
    <header className="bill-flex">
      <h2>Purchase bills</h2>
      <button className="primary" onClick={() => open('new')}>
        {pendingPurchaseBill() ? <><ReceiptText size={18}/>Review pending bill</> : <><Plus size={18}/>New purchase bill</>}
      </button>
    </header>
    {pendingSettlement() && <div className="workspace-error bill-flex" role="alert">
      {resume ? <><span>Save unconfirmed · {resume.bill.invoiceNumber}</span>
        <button className="secondary" onClick={() => open(resume)}>Review pending settlement</button></> :
        'Refresh inventory to load the bill for your pending settlement.'}
    </div>}
    {needsBill(target) && !selectBill(bills, target) &&
      <p className="workspace-error" role="alert">Choose one matching supplier invoice to continue.</p>}
  </>
}

export function Bills(props: Props) {
  const { items, bills, settlements, view, target, saved } = props
  const accounts = useMemo(() => accountsFor(bills, settlements), [bills, settlements])
  const [dialog, open] = useState(() => initialDialog(props))
  const close = () => open(undefined)
  const bill = dialog && dialog !== 'new' ? dialog.bill : undefined
  const account = bill && (accounts.find(row => row.bill.operationId === bill.operationId) ?? accountFor(bill, []))
  return <section className="bill-panel workspace-stack" aria-label="Purchase bills">
    <Header bills={bills} target={target} open={open}/>
    <BillRegister accounts={accounts} show={bill => open({ bill })} target={target}/>
    {dialog === 'new' && <ReceiveBill items={items} saved={bill => { open({ bill }); saved(bill) }}
      target={target?.action === 'new' ? target : undefined} close={close}/>}
    {dialog && dialog !== 'new' && account && <BillAccountDialog account={account} view={view}
      initial={dialog.action} close={close} refresh={() => saved(account.bill)}/>}
  </section>
}
