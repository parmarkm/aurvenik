import { accounts } from '../../shared/books'
import { deliveries, type PayableBook, type PayableChange, type PayableEffect } from '../../shared/payables'
import { formatQuantity } from '../../shared/supply'
import { inr } from '../rupee'
import { Facts } from './fields'
import { BillLines } from './Invoice'
import { MappingReview } from './Mapping'
import { CreditFacts } from './TaxFields'
import { lineLabel } from './sources'

type Details = { book: PayableBook; change: PayableChange; effect: PayableEffect }

function Journal({ book, effect }: Pick<Details, 'book' | 'effect'>) {
  const journal = effect.journal
  if (!journal) return <p>No journal movement for this decision.</p>
  const chart = new Map(accounts(book.books.entries).map(item => [item.code, item.name]))
  return <div>
    <h3>Journal · {journal.date}</h3>
    <p>{journal.narration}</p>
    <ul className="books-list">{journal.lines.map(row => <li key={row.code}>
      <span>{row.code} · {chart.get(row.code)}</span>
      <strong>{row.side === 'credit' ? 'Credit' : 'Debit'} {inr(row.paise)}</strong>
    </li>)}</ul>
  </div>
}

function Document({ book, change, effect }: Details) {
  const bill = 'billId' in change && book.bills.find(b => b.operationId === change.billId)
  const line = bill && 'receiptId' in change && bill.lines.find(l => l.receiptId === change.receiptId)
  const advance = change.action === 'applyAdvance' && book.entries.find(e => e.operationId === change.advanceId)?.change
  return <>
    <Facts items={{
      Date: change.date, Supplier: effect.supplier ?? (bill ? bill.supplier : undefined), Invoice: effect.invoiceNumber,
      Amount: 'amount' in change ? inr(change.amount) : undefined, Reference: 'reference' in change && change.reference || undefined,
      'Cost destination': 'destination' in change ? change.destination : undefined,
      Advance: advance && advance.action === 'advance' ? advance.reference : undefined,
      'Evidence reference': 'evidence' in change ? change.evidence : undefined,
    }}/>
    {change.action === 'postBill' && bill && <>
      <Facts items={{ 'Invoice date': bill.invoiceDate, 'Gross payable': inr(bill.total), 'Payment due': change.due,
        'Supplier GSTIN': change.supplierGstin || 'Unavailable',
        Recipient: effect.registration?.gstin || 'Unregistered', Site: book.sites.find(s => s.id === change.siteId)?.code,
        'Purchase check': book.checks.find(c => c.id === change.checkId)?.document.reference ?? 'No link' }}/>
      <BillLines book={book} bill={bill}/>
    </>}
    {line && <p>Original line · {lineLabel(line)}</p>}
    {change.action === 'return' && line && <p>Send back {change.quantity} {line.kind === 'ingredient' ? 'g' : 'units'}
      {' '}· Supplier credit {inr(effect.settlement?.amount ?? 0)}</p>}
    <p>Reason · {change.reason}</p>
  </>
}

function Evidence({ book, change, effect }: Details) {
  const lots = deliveries(book)
  const goods = effect.accrued ? [effect.accrued] : effect.cleared
  const check = 'checkId' in change && book.checks.find(c => c.id === change.checkId)
  return <>
    {goods?.map(item => {
      const lot = lots.find(d => d.receiptId === item.receiptId)
      return lot && <p key={lot.receiptId}>{effect.accrued ? 'Accrual' : 'Cleared'} · {lot.reference} · {lot.lot}
        {' '}· {formatQuantity(item.quantity, lot.kind)} · {inr(item.amount)}</p>
    })}
    {change.action === 'reviewITC' && <Facts items={{
      Use: change.use, 'GSTR-2B': change.statement, IMS: change.ims, Reviewer: change.reviewer, 'Review due': change.due,
      'Purchase check': check ? '#' + check.revision + ' · ' + check.document.reference : undefined,
    }}/>}
    {effect.taxes?.map(({ receiptId, credit }) => {
      const bill = 'billId' in change && book.bills.find(b => b.operationId === change.billId)
      const line = bill && bill.lines.find(l => l.receiptId === receiptId)
      return <div key={receiptId} className="ap-line workspace-stack">
        <strong>{line ? line.code : 'Line'} · Input tax {inr(credit.tax)}</strong><CreditFacts credit={credit}/>
      </div>
    })}
  </>
}

export function JournalReview(props: Details) {
  const { book, change, effect } = props
  return <>
    <p>{effect.summary}</p>
    <Document {...props}/>
    {change.action === 'setup' ? <MappingReview books={book.books} mapping={change.mapping}/> :
      <><Evidence {...props}/><Journal book={book} effect={effect}/></>}
  </>
}
