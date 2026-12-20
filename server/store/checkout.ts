import { createHash } from 'node:crypto'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { MenuError, type MenuData, type MenuProduct } from '../../shared/products'
import type { Checkout, OrderItem, Sale, SaleLine } from '../../shared/contracts'
import { defaultSettings, receiptInfo } from '../../shared/settings'
import { write } from './activity/context'
import { staleCart } from './cartChecks'
import { completeHold } from './holds'
import { readMenu } from './products'
import { prepareSaleMaterials } from './saleMaterials'
import { insertSale, previousSale, type Receipt } from './saleRows'
import { readSettings } from './settings'
import { settleStock } from './stock'

export { readSales, saleExists } from './saleRows'

type Clock = () => Date
export const calendar = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' })

function fingerprint({ service, items, claimId, cartCommand }: Checkout): string {
  // A client may rebuild a cart in a different display order after reconnecting.
  const cart = items
    .map(({ productId, quantity }) => [productId, quantity] as const)
    .sort(([a], [b]) => a.localeCompare(b, 'en'))
  // Preserve the fingerprint of earlier payments with no reservation.
  const payload = claimId === undefined ? [service, cart] : [service, cart, claimId]
  const target = cartCommand ? [...payload, { cartCommand }] : payload
  return createHash('sha256').update(JSON.stringify(target)).digest('hex')
}

function priceLine({ productId, quantity }: OrderItem, products: MenuProduct[]): SaleLine {
  const product = products.find(({ id }) => id === productId)
  if (!product) throw new MenuError('Unknown product in cart.', 400)
  if (!product.active) throw new MenuError('Remove archived items before checkout.', 412)
  return { productId, quantity, name: product.name, price: product.price }
}

function makeReceipt(input: Checkout, now: Date, menu: MenuData): Receipt {
  if ((input.menuRevision ?? 0) !== menu.revision) {
    throw new MenuError('The menu changed. Review the order and its new total before checkout.', 412)
  }
  const lines = input.items.map(item => priceLine(item, menu.products))
  const total = lines.reduce((sum, line) => sum + line.price * line.quantity, 0)
  return { createdAt: now.toISOString(), service: input.service, lines, total }
}

function replay(prior: { fingerprint: string; sale: Sale }, key: string): Sale {
  if (prior.fingerprint !== key) {
    throw Object.assign(new Error('This checkout ID was used for a different order.'), {
      statusCode: 409,
    })
  }
  return prior.sale
}

export function checkout(db: PgliteDatabase, input: Checkout, clock: Clock, actor: string): Promise<Sale> {
  const { operationId } = input
  const key = fingerprint(input)
  // PGlite serializes transactions on its single connection. Replay the snapshot
  // before looking at today's prices, even when a product is no longer sold.
  return write(db, async (tx) => {
    const prior = await previousSale(tx, operationId)
    if (prior && input.cartCommand && prior.fingerprint !== key) throw staleCart()
    if (prior) return replay(prior, key)

    const now = clock()
    const claimedHold = await completeHold(tx, operationId, now, input.cartCommand ? undefined : input.claimId)
    const menu = await readMenu(tx)
    const receipt = makeReceipt(input, now, menu)
    const batches = await settleStock(tx, input, calendar.format(now), menu, actor, now, !!claimedHold)
    const recordUsage = await prepareSaleMaterials(tx, input, menu, actor, now, batches)
    const saved = await readSettings(tx)
    const snapshot = receiptInfo({ ...defaultSettings, ...saved })
    const sale = await insertSale(tx, {
      operationId,
      fingerprint: key,
      businessDay: calendar.format(now),
      receipt: { ...receipt, receiptInfo: snapshot, ...(batches?.length ? { batches } : {}) },
    })
    await recordUsage(sale.number)
    return sale
  })
}
