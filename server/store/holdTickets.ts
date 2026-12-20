import { HoldError, type HoldInput, type Held } from '../../shared/holds'
import type { KitchenTicket } from '../../shared/kitchen'
import type { MenuData } from '../../shared/products'

type TicketSource = {
  held: Held | null
  state: string
  ticketLines: KitchenTicket['lines'] | null
  sequence: number
}

// A changed menu cannot establish what a cashier saw at the time of the hold.
export function ticketLines(input: HoldInput, menu: MenuData): KitchenTicket['lines'] | null {
  if (input.menuRevision !== menu.revision) return null
  const names = new Map(menu.products.filter(p => p.active).map(p => [p.id, p.name]))
  const lines = []
  for (const { productId, quantity } of input.items) {
    const name = names.get(productId)
    if (!name) return null
    lines.push({ name, quantity })
  }
  return lines
}

export function kitchenTicket(row: TicketSource | undefined): KitchenTicket {
  if (!row?.held || row.state !== 'active') {
    throw new HoldError('This order is no longer on hold. Check the held orders list.', 409)
  }
  if (!row.ticketLines) {
    throw new HoldError('Ticket unavailable for this older order because the menu changed. Review the order.', 409)
  }
  const { label, service, createdAt } = row.held
  return { number: row.sequence, label, service, createdAt, lines: row.ticketLines }
}
