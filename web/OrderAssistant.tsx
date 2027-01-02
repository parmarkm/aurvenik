import { AISettingsButton } from './AISettingsButton'
import { kitchenReview } from '../shared/counterPrompt'
import { CounterReview } from './CounterReview'
import { useOrderReview } from './useOrderReview'
import { planCode } from '../shared/planCode'
import { ArrowRight, CheckCircle2 } from 'lucide-react'
import type { Basket } from '../shared/basket'
import type { SaleLine } from '../shared/contracts'
import { money, sum } from './format'
import type { Order } from './order'
import { Prompt } from './Prompt'
import { useCustomerRequest } from './customerOrder'

type Props = { order: Order; enabled: boolean; settings: () => void }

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

function Preview({ order, target, reset, batch }: { order: Order; target: Basket; reset: () => void; batch?: number }) {
  const lines = target.items.map(order.priceLine)
  return <section className="order-review" aria-label="Proposed order">
    <div className="review-heading">
      <b>Proposed order</b>
      {order.service !== target.service && <><del>{order.service}</del><ArrowRight size={14}/></>}
      {target.service}
    </div>
    {batch && <p>Adding one from batch <b>{planCode(batch)}</b></p>}
    <ProposedItems original={order.lines} lines={lines}/>
    {order.member?.view.selected && <p>Review membership and savings after applying the changes.</p>}
    <div className="review-total"><span>{order.member?.view.selected ? 'Menu total' : 'New total'}</span><strong>{money(sum(lines))}</strong></div>
    <div className="actions">
      <button className="secondary" onClick={reset}>Cancel</button>
      <button className="primary" disabled={order.payment !== 'editing' || order.stockBusy || order.heldStock} onClick={() => {
        order.apply(order.draft, target, batch)
        reset()
      }}><CheckCircle2 size={18}/>Apply to order</button>
    </div>
  </section>
}

export function OrderAssistant({ order, enabled, settings }: Props) {
  const { text, edit, error, target, batch, panel, choice, busy, submit } = useOrderReview(order)
  const customerRequest = useCustomerRequest()
  function review(instructions: string) {
    const amendment = kitchenReview(instructions)
    if (amendment && order.kitchen) {
      edit('')
      order.kitchen.review(amendment.label)
      return
    }
    const open = customerRequest(instructions)
    if (!open) return submit(instructions)
    edit('')
    open()
  }
  return <div className="order-ai">
    {!enabled && <div className="setup-ai">
      <p>Local commands are available. Enable AI for free-form orders.</p>
      <AISettingsButton open={settings}/>
    </div>}
    <Prompt task="order" label="Order instructions" placeholder={!enabled ? 'Show current order' : order.count ? 'Make that one cappuccino' :
      'Two cappuccinos and a loaf, takeaway'} value={text} busy={busy} change={edit}
      action="Review order" submit={review}/>
    {error && <p role="alert">{error}</p>}
    {panel && <CounterReview order={order} panel={panel} choice={choice} close={() => edit('')}/>}
    {target && <Preview order={order} batch={batch} target={target} reset={() => edit('')}/>}
  </div>
}
