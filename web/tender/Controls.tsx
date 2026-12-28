import { useState } from 'react'
import { Banknote, LoaderCircle } from 'lucide-react'
import type { Checkout } from '../../shared/contracts'
import { parsePaise } from '../../shared/books/posting'
import { receiptTender, type TenderAllocation, type TenderTotals } from '../../shared/tender'
import type { TenderChoice } from '../../shared/tenderPrompt'
import { checkBilling } from '../api'
import { CapturedAmounts } from './PaidTender'

type Method = TenderChoice['method']
const methods = { cash: 'Cash', upi: 'UPI', card: 'Card', split: 'Split' } as const
const fields = ['cash', 'upi', 'card'] as const

type Amounts = Partial<Record<keyof TenderAllocation, string>>

function entered(choice?: TenderChoice): Amounts {
  if (choice?.method !== 'split' || !choice.allocation) return {}
  return Object.fromEntries(Object.entries(choice.allocation).map(([key, paise]) => {
    const value = BigInt(paise)
    return [key, (value / 100n) + '.' + String(value % 100n).padStart(2, '0')]
  }))
}

function allocation(amounts: Amounts, total: number, method: Exclude<Method, 'cash'>) {
  if (method !== 'split') return receiptTender({ total, tender: { [method]: total } })
  const tender: TenderAllocation = {}
  for (const key of fields) {
    const raw = amounts[key]?.trim()
    if (!raw) continue
    const value = parsePaise(raw)
    if (!value) return null
    tender[key] = value
  }
  if (Object.keys(tender).length < 2) return null
  return receiptTender({ total, tender })
}

function SplitAmounts({ amounts, edit }: { amounts: Amounts; edit: (amounts: Amounts) => void }) {
  return <div className="tender-amounts">
    {fields.map(key => <label className="workspace-label" key={key}>{methods[key]} amount (₹)
      <input className="workspace-control" type="text" inputMode="decimal" maxLength={18} value={amounts[key] ?? ''}
        onChange={event => edit({ ...amounts, [key]: event.target.value })}/>
    </label>)}
    <p>Enter amounts for at least two methods. Leave unused fields blank.</p>
  </div>
}

function useTenderReview(order: Checkout, total: number, choice?: TenderChoice) {
  const [{ method, amounts }, draft] = useState(() => ({ method: choice?.method ?? 'cash', amounts: entered(choice) }))
  const [reviewed, approve] = useState<TenderTotals>()
  const [error, report] = useState('')
  const [checking, check] = useState(false)
  function reset() { approve(undefined); report('') }
  async function review() {
    if (method === 'cash' || checking) return
    const tender = allocation(amounts, total, method)
    if (!tender || total <= 0) return report('Enter payment amounts that add up to the order total.')
    check(true)
    report('')
    try {
      await checkBilling({ ...order, tender })
      approve(tender)
    } catch (cause) {
      report(cause instanceof Error ? cause.message : 'Could not review this payment. Try again.')
    } finally { check(false) }
  }
  return {
    method, amounts, reviewed, error, checking, review, reset,
    select: (method: Method) => { draft({ method, amounts }); reset() },
    edit: (amounts: Amounts) => { draft({ method, amounts }); reset() },
  }
}

type Props = {
  order: Checkout; amount: number; choice?: TenderChoice; saving: boolean
  pay: (tender?: TenderAllocation) => void; close: () => void
}
type State = ReturnType<typeof useTenderReview>

function Methods({ state, disabled }: { state: State; disabled: boolean }) {
  return <fieldset className="tender-method" disabled={disabled}>
    <label className="workspace-label">Payment method
      <select className="workspace-control" value={state.method} onChange={event => state.select(event.target.value as Method)}>
        {Object.entries(methods).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
    </label>
    {state.method === 'split' && !state.reviewed && <SplitAmounts amounts={state.amounts} edit={state.edit}/>}
  </fieldset>
}

function Confirmation({ state, saving, pay }: Pick<Props, 'saving' | 'pay'> & { state: State }) {
  if (state.method === 'cash') return <button className="primary" disabled={saving} onClick={() => pay()}>
    {saving ? <><LoaderCircle className="animate-spin"/>Saving…</> : <><Banknote/>Confirm cash</>}
  </button>
  if (!state.reviewed) return <button className="primary" disabled={state.checking} onClick={state.review}>
    {state.checking ? 'Checking…' : 'Review payment'}
  </button>
  return <button className="primary" disabled={saving} onClick={() => pay(state.reviewed)}>
    {saving ? <><LoaderCircle className="animate-spin"/>Saving…</> : 'Confirm payment received'}
  </button>
}

export function TenderControls({ order, amount, choice, saving, pay, close }: Props) {
  const state = useTenderReview(order, amount, choice)
  return <div className="tender-controls">
    <Methods state={state} disabled={saving || state.checking || !!state.reviewed}/>
    {state.method === 'cash' && <p>Confirm once you have the cash.</p>}
    {state.reviewed && <div className="workspace-stack">
      <CapturedAmounts tender={state.reviewed}/>
      <p>Check the received amounts on the UPI app or card terminal and count any cash before confirming.</p>
    </div>}
    {state.error && <p role="alert" className="workspace-error">{state.error}</p>}
    <div className="actions">
      <button className="secondary" disabled={saving} onClick={close}>Cancel</button>
      {state.reviewed && <button className="secondary" disabled={saving} onClick={state.reset}>Edit payment</button>}
      <Confirmation {...{ state, saving, pay }}/>
    </div>
  </div>
}
