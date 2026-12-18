import { useState } from 'react'
import { ChevronRight, X } from 'lucide-react'
import type { MaterialBill } from '../../../shared/materialBills'
import { materialKey } from '../../../shared/materials'
import { money, businessDate } from '../../format'
import { accountTotals, supplierBalances, type BillAccount } from './accounts'
import type { Target } from './billDraft'
import { searchAccounts } from './billSearch'

type Props = { accounts: BillAccount[]; show: (bill: MaterialBill) => void; target?: Target }
type Mode = 'all' | 'open' | 'suppliers'

function Entry({ account: { bill, balance }, show }: { account: BillAccount; show: Props['show'] }) {
  const status = balance.due ? money(balance.due) + ' due' : balance.credit ? money(balance.credit) + ' credit' : 'Settled'
  return <li>
    <button className="bill-row" aria-label={'View bill ' + bill.invoiceNumber + ' from ' + bill.supplier}
      aria-description={businessDate(bill.invoiceDate) + ' · ' + money(bill.total) + ' · ' + status} onClick={() => show(bill)}>
      <span>
        <strong>{bill.supplier}</strong>
        <small>{bill.invoiceNumber} · {businessDate(bill.invoiceDate)}</small>
      </span>
      <span><strong>{money(bill.total)}</strong><small>{status}</small></span>
      <ChevronRight size={18}/>
    </button>
  </li>
}

function Suppliers({ accounts, choose }: Pick<Props, 'accounts'> & { choose: (supplier: string) => void }) {
  return <ul>{supplierBalances(accounts).map(({ supplier, count, due, credit }) => <li key={supplier}>
    <button className="bill-row" aria-label={'Bills from ' + supplier}
      aria-description={money(due) + ' due · ' + money(credit) + ' credit'} onClick={() => choose(supplier)}>
      <span><strong>{supplier}</strong><small>{count} {count === 1 ? 'bill' : 'bills'}</small></span>
      <span><strong>{money(due)} due</strong><small>{money(credit)} credit</small></span>
      <ChevronRight size={18}/>
    </button>
  </li>)}</ul>
}

function Totals({ accounts }: Pick<Props, 'accounts'>) {
  const { total, due, credit } = accountTotals(accounts)
  return <dl className="bill-totals">
    <div><dt>{accounts.length} {accounts.length === 1 ? 'bill' : 'bills'} incl. tax</dt><dd>{money(total)}</dd></div>
    <div><dt>Outstanding</dt><dd>{money(due)}</dd></div>
    <div><dt>Supplier credit</dt><dd>{money(credit)}</dd></div>
  </dl>
}

function useRegister(accounts: BillAccount[], target?: Target) {
  const [text, change] = useState(target?.invoiceNumber ?? target?.search ?? target?.item ?? target?.supplier ?? '')
  const [mode, setMode] = useState<Mode>(target?.action === 'payables' ? 'suppliers' : 'all')
  const [supplier, filter] = useState('')
  const [limit, more] = useState(25)
  function search(value: string) {
    change(value)
    more(25)
  }
  function switchMode(next: Mode, name = supplier) {
    filter(next === 'suppliers' ? '' : name)
    setMode(next)
    search(next === 'suppliers' || mode === 'suppliers' ? '' : text)
  }
  const suppliers = mode === 'suppliers'
  const rows = suppliers ? accounts.filter(row => materialKey(row.bill.supplier).includes(materialKey(text))) :
    searchAccounts(accounts, text, supplier, mode === 'open')
  return { text, mode, supplier, suppliers, rows, switchMode, search, limit, more }
}

function Filter({ mode, suppliers, text, search, supplier, switchMode }: ReturnType<typeof useRegister>) {
  return <>
    {supplier && <button className="stock-link" onClick={() => switchMode(mode, '')}>
      {supplier}<X size={16} aria-label="Clear supplier"/>
    </button>}
    <label className="workspace-label">{suppliers ? 'Search suppliers' : 'Search purchase bills'}
      <input type="search" value={text} className="workspace-control" onChange={event => search(event.target.value)}
        placeholder={suppliers ? 'Supplier name' : 'Supplier, invoice, payment, credit, material, code or lot'}/>
    </label>
  </>
}

export function BillRegister({ accounts, show, target }: Props) {
  const filter = useRegister(accounts, target)
  const { rows, suppliers, mode, switchMode, limit, more } = filter
  return <section className="bill-register workspace-card workspace-stack">
    <nav className="stock-tabs" aria-label="Accounts payable">
      <button aria-pressed={mode === 'all'} onClick={() => switchMode('all')}>All bills</button>
      <button aria-pressed={mode === 'open'} onClick={() => switchMode('open')}>Open bills</button>
      <button aria-pressed={suppliers} onClick={() => switchMode('suppliers')}>Supplier balances</button>
    </nav>
    <Filter {...filter}/>
    <Totals accounts={rows}/>
    {!rows.length && <p>{!accounts.length ? 'Save an invoice to track deliveries and payments here.' :
      mode === 'open' && !filter.text ? 'No bills outstanding.' : 'No bills match this search.'}</p>}
    {suppliers ? <Suppliers accounts={rows} choose={name => switchMode('all', name)}/> :
      <ul>{rows.slice(0, limit).map(account => <Entry key={account.bill.operationId} account={account} show={show}/>)}</ul>}
    {!suppliers && rows.length > limit && <button className="secondary" onClick={() => more(limit + 25)}>Show more bills</button>}
  </section>
}
