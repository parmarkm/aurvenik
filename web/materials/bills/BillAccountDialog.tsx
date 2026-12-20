import { useState } from 'react'
import { ChevronRight } from 'lucide-react'
import type { MaterialSettlement } from '../../../shared/materialSettlement'
import { businessDate, money } from '../../format'
import { usePermission } from '../../StaffGate'
import type { BillAccount } from './accounts'
import { BillDetail } from './BillSummary'
import { SettlementReceipt } from './SettlementRecord'
import { SettleBill } from './SettleBill'
import { settlementRestriction, managedRestriction, matchedGuidance, settlementTitle, type Action, type Context } from './settlementDraft'
import { pendingSettlement } from './settlementRecovery'

type Props = Context & { order?: { number: number; open: () => void }; initial?: Action; close: () => void; refresh: () => void }
type Access = { admin: boolean; reviewStock: boolean }

function restriction(action: Action, access: Access, context: Context) {
  if (action === 'return' && !access.reviewStock) return 'Only the owner or executive chef can return stock.'
  if (action !== 'return' && !access.admin) return 'Only the owner can record payments and price credits.'
  const pending = pendingSettlement()
  if (!pending || context.account.bill.matched && action === 'return') return settlementRestriction(context, action)
  if (pending.billId !== context.account.bill.operationId || pending.action !== action) {
    return 'Retry the pending settlement before recording another entry.'
  }
}

function Balances({ balance: { paid, credited, credit, due } }: BillAccount) {
  return <dl className="bill-totals">
    <div><dt>Paid</dt><dd>{money(paid)}</dd></div>
    <div><dt>{credited < 0 ? 'Net debit notes' : 'Credit notes'}</dt><dd>{money(Math.abs(credited))}</dd></div>
    <div><dt>{credit ? 'Supplier credit' : 'Due'}</dt><dd>{money(credit || due)}</dd></div>
  </dl>
}

function History({ entries, preview }: { entries: MaterialSettlement[]; preview: (entry: MaterialSettlement) => void }) {
  return <ul>{entries.map(entry => <li key={entry.operationId}>
    <button className="bill-row" onClick={() => preview(entry)}>
      <span><strong>{settlementTitle(entry)} · {entry.reference}</strong>
        <small>{businessDate(entry.date)} · {entry.actor}</small></span>
      <span>{money(entry.amount)}</span>
      <ChevronRight size={18}/>
    </button>
  </li>)}</ul>
}

type Actions = Access & { start: (action: Action) => void; account: BillAccount }
function Actions({ admin, reviewStock, start, account }: Actions) {
  const pending = pendingSettlement()
  if (pending) return pending.billId === account.bill.operationId ?
    <button className="secondary" onClick={() => start(pending.action)}>Review pending settlement</button> :
    <p>Retry the previous settlement from Purchase bills first.</p>
  if (!admin && !reviewStock) return null
  if (account.bill.managed) return <p>{managedRestriction}</p>
  return <div className="actions bill-changes">
    {admin && account.balance.due > 0 && <button className="secondary" onClick={() => start('payment')}>Record payment</button>}
    {admin && account.balance.credited < account.bill.total &&
      <button className="secondary" onClick={() => start('credit')}>Add credit note</button>}
    {reviewStock && (account.bill.matched ? <p>{matchedGuidance}</p> :
      <button className="secondary" onClick={() => start('return')}>Return stock</button>)}
  </div>
}

export function BillAccountDialog(props: Props) {
  const { initial, account, close, refresh } = props
  const [action, start] = useState(initial)
  const [suggestion, clear] = useState(props.suggestion)
  const [receipt, preview] = useState<MaterialSettlement>()
  const access = { admin: usePermission('admin'), reviewStock: usePermission('reviewStock') }
  const reason = action && restriction(action, access, props)
  if (receipt) return <SettlementReceipt bill={account.bill} entry={receipt} back={() => preview(undefined)} close={close}/>
  if (action && !reason) return <SettleBill {...props} suggestion={suggestion} action={action} back={() => { clear(undefined); start(undefined) }}
    saved={entry => { clear(undefined); preview(entry); start(undefined); refresh() }}/>
  return <BillDetail bill={account.bill} close={close}>
    <section className="bill-account workspace-stack" aria-label="Invoice balance">
      {props.order && <button className="secondary" onClick={props.order.open}>View purchase order PO-{props.order.number}</button>}
      <Balances {...account}/>
      <Actions {...access} start={start} account={account}/>
      {reason && <p role="alert" className="workspace-error">{reason}</p>}
      {!!account.entries.length && <History entries={account.entries} preview={preview}/>}
    </section>
  </BillDetail>
}
