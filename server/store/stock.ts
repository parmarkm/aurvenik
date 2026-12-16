import { isDeepStrictEqual } from 'node:util'
import { eq } from 'drizzle-orm'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { availableBakery, availableOutlet } from '../../shared/batches'
import { batchBalances } from './shortageRows'
import type { Checkout, OrderItem } from '../../shared/contracts'
import { StockError, type StockChange } from '../../shared/stock'
import { plans } from './batches'
import { find } from './holdRows'
import { allocate, summarizeStock } from './stockAllocation'
import { reserveClaims, stockPriority } from './stockPriority'
import { stockOrders } from './stockRows'

type Transaction = Pick<PgliteDatabase, 'select' | 'insert' | 'update'>
type Closed = (tx: Transaction, orderId: string) => Promise<boolean>

export function availableBatch({ number, snapshot }: typeof plans.$inferSelect, day: string, spent: number) {
  const expiry = snapshot.output?.expiry ?? snapshot.expiry
  const sellable = expiry >= day
  return {
    number, productId: snapshot.productId, expiry,
    bakery: sellable ? availableBakery(snapshot) : 0,
    outlet: sellable ? availableOutlet(snapshot, spent) : 0,
    held: sellable && !!snapshot.shortages?.outlet.pending,
  }
}

async function availability(tx: Pick<Transaction, 'select'>, day: string, own?: string) {
  const rows = await tx.select().from(plans)
  const priority = stockPriority(await tx.select().from(stockOrders))
  const balances = await batchBalances(tx, rows)
  const batches = balances.map(row => {
    const batch = availableBatch(row, day, priority.sold.get(row.number) ?? 0)
    return { ...batch, outlet: priority.outlet(row.number, batch.outlet, own) }
  }).sort((a, b) => a.expiry.localeCompare(b.expiry) || a.number - b.number)
  return { batches, next: priority.next }
}

async function existing(tx: Pick<Transaction, 'select'>, id: string) {
  const [record] = await tx.select().from(stockOrders).where(eq(stockOrders.orderId, id))
  return record
}

function byProduct(items: OrderItem[]) {
  return Object.fromEntries(items.map(({ productId, quantity }) => [productId, quantity]))
}

export async function checkStock(tx: Transaction, orderId: string, items: OrderItem[], day: string) {
  const { batches } = await availability(tx, day, orderId)
  const tracked = new Set(batches.map(batch => batch.productId))
  const wanted = byProduct(items.filter(item => tracked.has(item.productId)))
  const prior = await existing(tx, orderId)
  const reserved: Record<string, number> = Object.create(null)
  for (const line of prior?.allocation ?? []) {
    const batch = batches.find(item => item.number === line.batch)
    if (batch?.held && batch.outlet < line.quantity) {
      throw new StockError('A stock shortage affects this reservation. Ask the owner to review it in Night close.')
    }
    if (!batch || batch.outlet < line.quantity) throw new StockError('Reserved stock has expired or is unavailable.')
    reserved[line.productId] = (reserved[line.productId] ?? 0) + line.quantity
  }
  if (!isDeepStrictEqual(wanted, { ...reserved }) || (prior && prior.state !== 'open')) {
    throw new StockError('Reserve outlet stock in the cart before continuing.')
  }
  return prior
}

export async function settleStock(tx: Transaction, order: Checkout, day: string) {
  const prior = await checkStock(tx, order.operationId, order.items, day)
  if (prior) await tx.update(stockOrders).set({ state: 'sold' }).where(eq(stockOrders.orderId, order.operationId))
  return prior?.allocation
}

export async function cancelStock(tx: Pick<Transaction, 'update'>, orderId: string) {
  await tx.update(stockOrders).set({ state: 'cancelled' }).where(eq(stockOrders.orderId, orderId))
}

function sameChange(a: StockChange, b: StockChange) {
  return a.previous === b.previous && a.scan === b.scan && isDeepStrictEqual(byProduct(a.items), byProduct(b.items))
}

async function reserve(tx: Transaction, input: StockChange, day: string, sold: Closed) {
  const prior = await existing(tx, input.orderId)
  if (await find(tx, input.orderId) || await sold(tx, input.orderId) || (prior && prior.state !== 'open')) {
    throw new StockError('This order is already held or closed.')
  }
  if (prior?.change.command === input.command) {
    if (!sameChange(prior.change, input)) throw new StockError('This stock update ID was already used.')
    return { command: input.command, allocation: prior.allocation }
  }
  if (prior?.change.command !== input.previous) throw new StockError('The reservation changed. Reopen the order.')
  const { batches, next } = await availability(tx, day, input.orderId)
  const allocation = allocate(input.items, batches, prior?.allocation ?? [], input.scan)
  const claims = reserveClaims(prior, allocation, next)
  const value = { change: { ...input, claims }, allocation }
  await tx.insert(stockOrders).values({ orderId: input.orderId, state: 'open', ...value })
    .onConflictDoUpdate({ target: stockOrders.orderId, set: value })
  return { command: input.command, allocation }
}

export function stockStore(db: PgliteDatabase, day: () => string, sold: Closed) {
  return {
    read: () => db.transaction(async tx => summarizeStock((await availability(tx, day())).batches)),
    reserve: (input: StockChange) => db.transaction(tx => reserve(tx, input, day(), sold)),
  }
}
