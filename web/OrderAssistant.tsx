import { AISettingsButton } from './AISettingsButton'
import { useRef, useState } from 'react'
import { ArrowRight, CheckCircle2 } from 'lucide-react'
import type { Basket } from '../shared/basket'
import type { Checkout, SaleLine } from '../shared/contracts'
import { reviewOrder, ApiError } from './api'
import { money, sum } from './format'
import type { Order } from './order'
import { Prompt } from './Prompt'

type Review = { base: Checkout; target?: Basket; error?: string }
type Props = { order: Order; enabled: boolean; settings: () => void }

function reviewStatus(pending: Review | undefined, base: Checkout) {
  const changed = pending && pending.base !== base
  const error = changed ? 'The order changed. Review your instructions again.' : pending?.error
  const target = changed ? undefined : pending?.target
  return { error, target, busy: !!pending && !target && !error }
}

function useReview(order: Order) {
  const [text, write] = useState('')
  const [pending, set] = useState<Review>()
  const request = useRef(0)
  function edit(value: string) {
    request.current++
    write(value)
    set(undefined)
  }
  async function submit(instructions: string) {
    const id = ++request.current
    const base = order.draft
    set({ base })
    try {
      const target = await reviewOrder(instructions, { items: base.items, service: base.service }, order.menu.data.revision)
      if (id === request.current) set({ base, target })
    } catch (e) {
      const error = e instanceof ApiError ? e.message : 'AI didn’t respond. Use the menu or try again.'
      if (id === request.current) set({ base, error })
    }
  }
  return { text, edit, submit, ...reviewStatus(pending, order.draft) }
}

function ProposedItems({ lines, original }: { lines: SaleLine[]; original: SaleLine[] }) {
  const removed = original.filter(line => !lines.some(next => next.productId === line.productId))
  return <ul>
    {lines.map(line => {
      const before = original.find(old => old.productId === line.productId)?.quantity
      return <li key={line.productId}>
        <span>{before && before !== line.quantity && <del>{before}</del>} {line.quantity} × {line.name}</span>
        <b>{money(line.price * line.quantity)}</b>
      </li>
    })}
    {removed.map(line => <li key={line.productId}><del>{line.name}</del><span>Remove</span></li>)}
    {!lines.length && <li>The order will be empty.</li>}
  </ul>
}

function Preview({ order, target, reset }: { order: Order; target: Basket; reset: () => void }) {
  const lines = target.items.map(order.priceLine)
  return <section className="order-review" aria-label="Proposed order">
    <div className="review-heading">
      <b>Proposed order</b>
      {order.service !== target.service && <><del>{order.service}</del><ArrowRight size={14}/></>}
      {target.service}
    </div>
    <ProposedItems original={order.lines} lines={lines}/>
    <div className="review-total"><span>New total</span><strong>{money(sum(lines))}</strong></div>
    <div className="actions">
      <button className="secondary" onClick={reset}>Cancel</button>
      <button className="primary" disabled={order.payment !== 'editing' || order.stockBusy || order.heldStock} onClick={() => {
        order.apply(order.draft, target)
        reset()
      }}><CheckCircle2 size={18}/>Apply to order</button>
    </div>
  </section>
}

export function OrderAssistant({ order, enabled, settings }: Props) {
  const { text, edit, error, target, busy, submit } = useReview(order)
  if (!enabled) return <div className="order-ai setup-ai">
    <p>Enable AI to type orders. You can always use the menu.</p>
    <AISettingsButton open={settings}/>
  </div>
  return <div className="order-ai">
    <Prompt task="order" label="Order instructions" placeholder={order.count ? 'Make that one cappuccino' :
      'Two cappuccinos and a loaf, takeaway'} value={text} busy={busy} change={edit}
      action="Review order" submit={submit}/>
    {error && <p role="alert">{error}</p>}
    {target && <Preview order={order} target={target} reset={() => edit('')}/>}
  </div>
}
