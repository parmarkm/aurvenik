import type { ClosingPreview } from '../../shared/closing'
import { money } from '../format'

export function Collections({ preview }: { preview: ClosingPreview }) {
  const { tenders, cash, orders, advanceCollected, advanceCount } = preview
  if (!tenders) return <p>Expected cash {money(cash)} from {orders} paid {orders === 1 ? 'order' : 'orders'}.</p>
  const { upi, card } = tenders
  return <dl className="close-collections" aria-label="Collections by payment method">
    <div><dt>Expected cash</dt><dd>{money(cash)}</dd></div>
    <div><dt>UPI recorded</dt><dd>{money(upi)}</dd></div>
    <div><dt>Card recorded</dt><dd>{money(card)}</dd></div>
    {!!advanceCount && <div><dt>Advances received · {advanceCount}</dt><dd>{money(advanceCollected ?? 0)}</dd></div>}
    <div><dt>Total collected · {orders} paid {orders === 1 ? 'order' : 'orders'}</dt>
      <dd>{money(cash + upi + card)}</dd></div>
  </dl>
}
