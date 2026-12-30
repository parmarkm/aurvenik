import { Modal } from '../Modal'
import type { Order } from '../order'

export function Amendment({ order }: { order: Order }) {
  const kitchen = order.kitchen
  if (!kitchen?.dialog) return null
  const { busy, confirm, close, dialog: { review, error, pending } } = kitchen
  const command = pending ?? review?.command
  const item = order.menu.data.products.find(product => product.id === command?.productId)
  return <Modal title="Kitchen amendment" close={busy || pending ? undefined : close}>
    {review && <div className="hold-review">
      <h3>{review.label}</h3>
      <div><b>{item?.name}</b><strong>{review.before} → {review.command.quantity}</strong></div>
      <p>Pending confirmation. Save the new quantity on the order and kitchen ticket.</p>
    </div>}
    {pending && <p>Check the last request for {pending.quantity} × {item?.name ?? 'item'}.
      Retrying recovers the same amendment.</p>}
    {error && <p role="alert">{error}</p>}
    <div className="actions">
      {!pending && <button className="secondary" disabled={busy} onClick={close}>{review ? 'Cancel' : 'Back to order'}</button>}
      {command && <button className="primary" disabled={busy} onClick={confirm}>
        {busy ? 'Checking…' : pending ? 'Retry amendment' : 'Confirm amendment'}
      </button>}
    </div>
  </Modal>
}
