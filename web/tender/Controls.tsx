import { useSandboxAvailability } from '../upiSandbox/useAvailability'
import { useState } from 'react'
import { methodNames, type ChannelPayments } from '../../shared/paymentSettings'
import { useModes } from './useModes'
import { Banknote, LoaderCircle } from 'lucide-react'
import type { Checkout } from '../../shared/contracts'
import { parsePaise } from '../../shared/books/posting'
import { receiptTender, type TenderAllocation, type TenderTotals } from '../../shared/tender'
import type { TenderChoice } from '../../shared/tenderPrompt'
import { ApiError, checkBilling } from '../api'
import { CapturedAmounts } from './PaidTender'

type Method = TenderChoice['method']
const methods = { ...methodNames, split: 'Split' } as const

type Amounts = Partial<Record<keyof TenderAllocation, string>>

function entered(choice?: TenderChoice): Amounts {
  if (choice?.method !== 'split' || !choice.allocation) return {}
  return Object.fromEntries(Object.entries(choice.allocation).map(([key, paise]) => {
    const value = BigInt(paise)
    return [key, (value / 100n) + '.' + String(value % 100n).padStart(2, '0')]
  }))
}

function allocation(amounts: Amounts, total: number, method: Exclude<Method, 'cash'>, fields: ChannelPayments['split']) {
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

function SplitAmounts({ amounts, edit, fields }: { amounts: Amounts; edit: (amounts: Amounts) => void; fields: ChannelPayments['split'] }) {
  return <div className="tender-amounts">
    {fields.map(key => <label className="workspace-label" key={key}>{methods[key]} amount (₹)
      <input className="workspace-control" type="text" inputMode="decimal" maxLength={18} value={amounts[key] ?? ''}
        onChange={event => edit({ ...amounts, [key]: event.target.value })}/>
    </label>)}
    <p>Enter amounts for at least two methods. Leave unused fields blank.</p>
  </div>
}

function initialTender(policy: ChannelPayments, choice?: TenderChoice) {
  const options: Method[] = policy.split.length > 1 ? [...policy.enabled, 'split'] : policy.enabled
  const accepted = choice && options.includes(choice.method) &&
    (choice.method !== 'split' || Object.keys(choice.allocation ?? {}).every(key => policy.split.some(method => method === key)))
  return {
    options, initial: { method: accepted ? choice.method : policy.default, amounts: entered(accepted ? choice : undefined) },
    rejected: choice && !accepted ? 'Requested payment method unavailable. Check the available options.' : '',
  }
}

function useTenderReview(order: Checkout, total: number, policy: ChannelPayments, choice?: TenderChoice, invalidate?: () => void) {
  const { options, initial, rejected } = initialTender(policy, choice)
  const [{ method, amounts }, draft] = useState(initial)
  const [reviewed, approve] = useState<TenderTotals>()
  const [error, report] = useState(rejected)
  const [checking, check] = useState(false)
  function reset() { approve(undefined); report('') }
  async function review() {
    if (method === 'cash' || checking) return
    const tender = allocation(amounts, total, method, policy.split)
    if (!tender || total <= 0) return report('Enter payment amounts that add up to the order total.')
    check(true)
    report('')
    try {
      await checkBilling({ ...order, tender })
      approve(tender)
    } catch (cause) {
      if (cause instanceof ApiError && cause.memberIssue) invalidate?.()
      report(cause instanceof Error ? cause.message : 'Could not review this payment. Try again.')
    } finally { check(false) }
  }
  return {
    method, amounts, reviewed, error, checking, review, reset, options, split: policy.split,
    select: (method: Method) => { draft({ method, amounts }); reset() },
    edit: (amounts: Amounts) => { draft({ method, amounts }); reset() },
  }
}

type Props = {
  order: Checkout; amount: number; choice?: TenderChoice; saving: boolean
  pay: (tender?: TenderAllocation) => void; close: () => void; startSandbox?: () => void
  invalidate?: () => void
}
type State = ReturnType<typeof useTenderReview>

function Methods({ state, disabled }: { state: State; disabled: boolean }) {
  return <fieldset className="tender-method" disabled={disabled}>
    <label className="workspace-label">Payment method
      <select className="workspace-control" value={state.method} onChange={event => state.select(event.target.value as Method)}>
        {state.options.map(value => <option key={value} value={value}>{methods[value]}</option>)}
      </select>
    </label>
    {state.method === 'split' && !state.reviewed && <SplitAmounts amounts={state.amounts} edit={state.edit} fields={state.split}/>}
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

function PaymentReview({ order, amount, choice, saving, pay, close, policy, startSandbox, invalidate }: Props & { policy: ChannelPayments }) {
  const state = useTenderReview(order, amount, policy, choice, invalidate)
  const sandbox = useSandboxAvailability(!!startSandbox && state.method === 'upi')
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
      {sandbox && !state.reviewed && <button className="secondary" disabled={saving || state.checking} onClick={startSandbox}>
        Generate sandbox UPI QR
      </button>}
      <Confirmation {...{ state, saving, pay }}/>
    </div>
  </div>
}

export function TenderControls(props: Props) {
  const { policy, error, retry } = useModes(props.order.service)
  if (policy) return <PaymentReview {...props} policy={policy}/>
  return <div className="workspace-stack">
    {error ? <p role="alert">{error}</p> : <p role="status">Loading payment methods…</p>}
    <div className="actions">
      <button className="secondary" onClick={props.close}>Cancel</button>
      {error && <button className="secondary" onClick={retry}>Retry payment methods</button>}
    </div>
  </div>
}
