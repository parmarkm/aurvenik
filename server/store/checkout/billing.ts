import { createHash } from 'node:crypto'
import type { Checkout, OrderItem, SaleLine } from '../../../shared/contracts'
import { MenuError } from '../../../shared/products'

export type BilledOrder = {
  orderId: string
  service: Checkout['service']
  items: OrderItem[]
  totals: number[]
  advance?: number
  credit: boolean
  preorder: boolean
}

// The public POS accepts UUIDs only. This private namespace keeps reservations
// inaccessible even to a cashier who has seen the original approval ID.
export function billingKey(orderId: string) {
  return 'billing/' + createHash('sha256').update(orderId).digest('hex')
}

// A discount or tax can leave a remainder. Split at most one paisa per unit
// so existing receipt and product reports retain their integer-price contract.
function atGross(line: SaleLine, gross: number) {
  const price = Math.floor(gross / line.quantity)
  const extra = gross % line.quantity
  const rows = [{ ...line, price, quantity: line.quantity - extra }]
  if (extra) rows.push({ ...line, price: price + 1, quantity: extra })
  return rows
}

export function billedLines(lines: SaleLine[], totals: number[]) {
  const total = totals.reduce((sum, value) => sum + value, 0)
  if (totals.length !== lines.length || !Number.isSafeInteger(total) || total <= 0 ||
      totals.some(value => !Number.isSafeInteger(value) || value < 0)) {
    throw new MenuError('Review the approved billing amounts.', 400)
  }
  return { total, lines: lines.flatMap((line, i) => atGross(line, totals[i])) }
}
