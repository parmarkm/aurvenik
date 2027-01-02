import { createHash } from 'node:crypto'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { MenuError, type MenuData, type MenuProduct } from '../../shared/products'
import type { Checkout, OrderItem, Sale, SaleLine } from '../../shared/contracts'
import { defaultSettings, receiptInfo } from '../../shared/settings'
import { StockError } from '../../shared/stock'
import { receiptTender } from '../../shared/tender'
import { sessionCurrent } from '../operator'
import { requireReadiness } from './readiness'
import { write } from './activity/context'
import { staleCart } from './cartChecks'
import { billedLines, billingKey, type BilledOrder } from './checkout/billing'
import { prepareCustomerSale } from './customers'
import { completeHold } from './holds'
import { readMenu } from './products'
import { reviewMaterials, requireMaterials, prepareSaleMaterials } from './saleMaterials'
import { insertSale, previousSale, reserveReceiptNumber, type Receipt } from './saleRows'
import { readSettings } from './settings'
import { cancelBillingStock, planBillingStock, reserveBillingStock, settleStock } from './stock'

export { readCounterReceipts, readPaidSale, readRetailSale, readSales, saleExists } from './saleRows'

type Clock = () => Date
type Writer = Pick<PgliteDatabase, 'select' | 'selectDistinctOn' | 'execute' | 'insert' | 'update'>
export const calendar = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' })

function fingerprint({ member, service, items, claimId, cartCommand, customer, menuRevision, tender, reviewRef: inputRef }: Checkout, actor: string): string {
  // A client may rebuild a cart in a different display order after reconnecting.
  const cart = items
    .map(({ productId, quantity }) => [productId, quantity] as const)
    .sort(([a], [b]) => a.localeCompare(b, 'en'))
  // Preserve the fingerprint of earlier payments with no reservation.
  const payload = claimId === undefined ? [service, cart] : [service, cart, claimId]
  const target = cartCommand ? [...payload, { cartCommand }] : payload
  // Leave historical walk-in hashes unchanged. A linked payment belongs to
  // one operator and customer revision, independent of JSON property order.
  const approval = customer ? [...target, { actor, id: customer.id, revision: customer.revision, menuRevision }] : target
  const payment = tender ? [...approval, { actor, tender: [tender.cash ?? 0, tender.upi ?? 0, tender.card ?? 0] }] : approval
  const checked = inputRef ? [payment, actor, menuRevision, inputRef] : payment
  const bound = member ? [checked, actor, menuRevision, member.reviewRef, member.quoteRef, member.holdRevision] : checked
  return createHash('sha256').update(JSON.stringify(bound)).digest('hex')
}

function priceLine({ productId, quantity }: OrderItem, products: MenuProduct[]): SaleLine {
  const product = products.find(({ id }) => id === productId)
  if (!product) throw new MenuError('Unknown product in cart.', 400)
  if (!product.active) throw new MenuError('Remove archived items before checkout.', 412)
  return { productId, quantity, name: product.name, price: product.price }
}

export function makeReceipt(input: Checkout, now: Date, menu: MenuData): Receipt {
  if ((input.menuRevision ?? 0) !== menu.revision) {
    throw new MenuError('The menu changed. Review the order and its new total before checkout.', 412)
  }
  const lines = input.items.map(item => priceLine(item, menu.products))
  const total = lines.reduce((sum, line) => sum + line.price * line.quantity, 0)
  const tender = input.tender && receiptTender({ total, tender: input.tender })
  if (input.tender && (!tender || total <= 0)) throw new StockError('Payment amounts must match the order total.')
  return { createdAt: now.toISOString(), service: input.service, lines, total, ...(tender && { tender }) }
}

function replay(prior: { fingerprint: string; sale: Sale }, key: string, cartCommand?: string): Sale {
  if (prior.fingerprint !== key) {
    if (cartCommand) throw staleCart()
    throw Object.assign(new Error('This checkout ID was used for a different order.'), {
      statusCode: 409,
    })
  }
  return prior.sale
}

type Issue = Required<Pick<Sale, 'fiscal' | 'receiptInfo'>> & { verify: () => void }
type AutoIssue = (tx: Writer, sale: Sale, actor: string) => Promise<Issue | undefined>

type Settlement = {
  input: Checkout
  menu: MenuData
  receipt: Receipt & { billing?: 'cash' | 'credit' }
  key: string
  actor: string
  now: Date
  claimedHold?: boolean
  issue?: AutoIssue
  record?: (sale: Sale) => Promise<void>
}

async function settle(tx: Writer, { input, menu, receipt, key, actor, now, claimedHold, issue, record }: Settlement) {
  const businessDay = calendar.format(now)
  const batches = await settleStock(tx, input, businessDay, menu, actor, now, !!claimedHold)
  const recordUsage = await prepareSaleMaterials(tx, input, menu, actor, now, batches)
  const link = input.customer && await prepareCustomerSale(tx, input.customer, actor, input.linkConsent)
  const source = { ...receipt, ...(batches?.length ? { batches } : {}) }
  const number = issue && await reserveReceiptNumber(tx)
  const issued = issue && number !== undefined
    ? await issue(tx, { ...source, number, operationId: input.operationId }, actor) : undefined
  const snapshot = issued?.receiptInfo ?? receiptInfo({ ...defaultSettings, ...await readSettings(tx) })
  const sale = await insertSale(tx, {
    number, operationId: input.operationId, fingerprint: key, businessDay,
    receipt: { ...source, receiptInfo: snapshot, ...(issued && { fiscal: issued.fiscal }) },
  })
  await recordUsage(sale.number)
  await link?.(sale)
  await record?.(sale)
  issued?.verify()
  if (!sessionCurrent()) {
    throw Object.assign(new Error('Sign in again and review the payment.'), { statusCode: 403 })
  }
  return sale
}

type CheckMethod = (tx: Writer, input: Checkout, now: Date) => Promise<void>

type MemberPayment = (tx: Writer, input: Checkout, actor: string, now: Date) =>
  Promise<{ receipt: Receipt; record: (sale: Sale) => Promise<void> }>

export function checkout(
  db: PgliteDatabase, input: Checkout, clock: Clock, actor: string,
  issue?: AutoIssue, checkMethod?: CheckMethod, prepareMember?: MemberPayment,
): Promise<Sale> {
  const { operationId } = input
  const key = fingerprint(input, actor)
  // PGlite serializes transactions on its single connection. Replay the snapshot
  // before looking at today's prices, even when a product is no longer sold.
  return write(db, async (tx) => {
    const prior = await previousSale(tx, operationId)
    if (prior) return replay(prior, key, input.cartCommand)

    const now = clock()
    await requireReadiness(tx, input, actor, now, true)
    if (input.member && !prepareMember) throw new StockError('Verify the member again before taking payment.')
    const member = input.member ? await prepareMember!(tx, input, actor, now) : undefined
    const menu = await readMenu(tx)
    const receipt = member?.receipt ?? makeReceipt(input, now, menu)
    const claimedHold = await completeHold(tx, operationId, now, input.cartCommand ? undefined : input.claimId, input.items, receipt)
    await checkMethod?.(tx, input, now)
    return settle(tx, { input, menu, receipt, key, actor, now, issue, record: member?.record, claimedHold: !!claimedHold })
  })
}

type StockReview = Pick<BilledOrder, 'orderId' | 'items' | 'preorder'> & { readyDay?: string }

export async function previewBilledStock(
  tx: Pick<Writer, 'select' | 'selectDistinctOn'> & Partial<Pick<Writer, 'execute'>>,
  { orderId, items, preorder, readyDay }: StockReview, now: Date, bind?: (value: unknown) => void,
) {
  const day = readyDay ?? calendar.format(now)
  if (day < calendar.format(now)) throw new MenuError('Check the collection date.', 400)
  const { allocation } = await planBillingStock(tx, billingKey(orderId), items, day, preorder)
  if (!readyDay) {
    const decisions = requireMaterials(await reviewMaterials(tx, items, await readMenu(tx), now, allocation))
    if (decisions.length) bind?.(decisions)
  }
  return allocation
}

export function reservePreorder(tx: Writer, orderId: string, items: OrderItem[], readyDay: string, now: Date) {
  if (readyDay < calendar.format(now)) throw new MenuError('Check the collection date.', 400)
  return reserveBillingStock(tx, billingKey(orderId), items, readyDay, false)
}

export function cancelPreorder(tx: Writer, orderId: string) {
  return cancelBillingStock(tx, billingKey(orderId))
}

// Billing owns approval, replay and fiscal totals. A fresh approval joins
// regular checkout at stock settlement in the caller's transaction.
export async function issueBilledSale(tx: Writer, order: BilledOrder, actor: string, now: Date): Promise<Sale> {
  const { orderId, service, items, totals, credit, preorder, advance } = order
  const operationId = billingKey(orderId)
  const menu = await readMenu(tx)
  const input = { operationId, service, items, menuRevision: menu.revision }
  const base = makeReceipt(input, now, menu)
  const receipt: Settlement['receipt'] = {
    ...base, ...billedLines(base.lines, totals), billing: credit ? 'credit' : 'cash', ...(advance && { advance }),
  }
  await reserveBillingStock(tx, operationId, items, calendar.format(now), preorder)
  return settle(tx, { input, menu, receipt, key: operationId, actor, now })
}
