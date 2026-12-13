import { useState } from 'react'
import { Truck } from 'lucide-react'
import { planCode } from '../shared/planCode'
import { Modal } from './Modal'
import { usePermission } from './StaffGate'
import { ReplenishmentForm } from './batches/ReplenishmentForm'
import type { Order } from './order'

export function ReplenishmentPicker({ order }: { order: Order }) {
  const [open, show] = useState(false)
  const [selected, select] = useState<number>()
  const canRequest = usePermission('receive')
  const choices = order.menu.data.products.filter(product => product.active).flatMap(product =>
    (order.menu.data.stock?.[product.id]?.batches ?? []).filter(batch => batch.bakery > 0)
      .map(batch => ({ ...batch, name: product.name })))
  const choice = choices.find(batch => batch.number === selected)
  if (!canRequest || (!open && !choices.length)) return null
  return <>
    <button className="order-toggle restock" aria-label="Request replenishment" title="Request replenishment"
      onClick={() => show(true)}><Truck size={17}/><span>Restock</span></button>
    {open && <Modal title="Request bakery stock" close={() => show(false)}>
      <label className="batch-details">Batch
        <select aria-label="Batch" value={selected ?? ''} onChange={event => select(Number(event.target.value) || undefined)}>
          <option value="">Select a batch</option>
          {choices.map(batch => <option key={batch.number} value={batch.number}>
            {batch.name} · {planCode(batch.number)} · {batch.bakery} in bakery
          </option>)}
        </select>
      </label>
      {choice && <ReplenishmentForm key={choice.number} number={choice.number} limit={choice.bakery}/>}
    </Modal>}
  </>
}
