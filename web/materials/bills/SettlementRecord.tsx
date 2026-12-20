import { Printer } from 'lucide-react'
import type { MaterialBill } from '../../../shared/materialBills'
import { billBalance, type MaterialSettlement, type SettlementInput } from '../../../shared/materialSettlement'
import { Modal } from '../../Modal'
import { businessDate, money, time } from '../../format'
import { materialQuantity } from '../stockAction'
import type { BillAccount } from './accounts'
import { settlementTitle, lotName } from './settlementDraft'

type Props = { bill: MaterialBill; entry: SettlementInput | MaterialSettlement }

function ReturnSummary({ bill, entry }: Props) {
  if (entry.action !== 'return') return null
  const line = bill.lines.find(row => row.receiptId === entry.receiptId)
  return line && <div>
    <strong>{lotName(line)}</strong>
    <p>Return quantity · {materialQuantity(entry.quantity, line.kind)}</p>
    {line.expiry && <p>Expires {businessDate(line.expiry)}</p>}
  </div>
}

export function SettlementRecord({ bill, entry }: Props) {
  const posted = 'actor' in entry
  return <section className="bill-summary workspace-stack" data-print-invoice={posted ? '' : undefined}>
    <div>
      <div className="bill-flex"><h3>{bill.supplier}</h3><b>{bill.invoiceNumber}</b></div>
      <p>Supplier invoice · {businessDate(bill.invoiceDate)} · {money(bill.total)}</p>
    </div>
    <div>
      <strong>{settlementTitle(entry)} · {entry.reference}</strong>
      <p>{businessDate(entry.date)}</p>
      {entry.reason && <p>{entry.reason}</p>}
    </div>
    <ReturnSummary bill={bill} entry={entry}/>
    <dl><div className="bill-flex">
      <dt>{entry.action === 'payment' ? 'Payment' : entry.action === 'credit' && entry.debit ? 'Debit' : 'Credit incl. tax'}</dt><dd>{money(entry.amount)}</dd>
    </div></dl>
    {posted && <div>
      <p>Recorded by {entry.actor} · {businessDate(entry.at)} · {time(entry.at)} IST</p>
      <small>Internal purchase record · {entry.operationId}</small>
    </div>}
  </section>
}

export function Projection({ account, input }: { account: BillAccount; input: SettlementInput }) {
  const { due, credit } = billBalance(account.bill, [...account.entries, input])
  return <div>
    <strong>{credit ? 'Supplier credit after posting ' + money(credit) : 'Due after posting ' + money(due)}</strong>
    <p>{input.action === 'return' ? 'Confirm to remove these units from stock and record the credit.' :
      input.action === 'payment' ? 'This records the payment. No money will be transferred.' :
      'This credit changes the invoice balance only. Stock stays unchanged.'}</p>
  </div>
}

type Receipt = { bill: MaterialBill; entry: MaterialSettlement; back: () => void; close: () => void }
export function SettlementReceipt({ bill, entry, back, close }: Receipt) {
  return <Modal title={settlementTitle(entry) + ' recorded'} close={close}>
    <SettlementRecord bill={bill} entry={entry}/>
    <div className="actions">
      <button className="secondary" onClick={back}>Back to bill</button>
      <button className="secondary" onClick={() => window.print()}><Printer size={17}/>Print record</button>
      <button className="primary" onClick={close}>Done</button>
    </div>
  </Modal>
}
