import { write } from './activity/context'
import { isDeepStrictEqual } from 'node:util'
import { eq } from 'drizzle-orm'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { availableBakery, availableOutlet } from '../../shared/batches'
import { batchBalances } from './shortageRows'
import { byProduct, checkCartEdit, checkCartVersion, staleCart } from './cartChecks'
import type { Checkout } from '../../shared/contracts'
import type { Held } from '../../shared/holds'
import { requiresStock, type MenuData } from '../../shared/products'
import { StockError, type BatchAllocation, type StockChange } from '../../shared/stock'
import { plans } from './batches'
import { checkClaim, cleared } from './paymentClaim'
import { find } from './holdRows'
import { checkSaleMaterials } from './saleMaterials'
import { readMenu } from './products'
import { allocate, stockItems, summarizeStock } from './stockAllocation'
import { reserveClaims, stockPriority } from './stockPriority'
import { stockOrders } from './stockRows'

type Transaction = Pick<PgliteDatabase, 'select' | 'selectDistinctOn' | 'insert' | 'update'>
type Closed = (tx: Transaction, orderId: string) => Promise<boolean>
type Prior = typeof stockOrders.$inferSelect | undefined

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

export async function checkStock(tx: Transaction, order: Checkout, day: string, menu: MenuData, actor: string, claimedHold = false) {
  const { operationId: orderId, items } = order
  const prior = await existing(tx, orderId)
  if (!claimedHold) checkCartVersion(prior, order, actor)
  const { batches } = await availability(tx, day, orderId)
  const wanted = byProduct(stockItems(items, batches, menu.products))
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

export async function settleStock(
  tx: Transaction, order: Checkout, day: string, menu: MenuData, actor: string, now: Date, claimedHold: boolean,
) {
  const prior = await checkStock(tx, order, day, menu, actor, claimedHold)
  if (!claimedHold) checkClaim(prior?.change.payment ?? cleared, now, order.claimId)
  if (prior) await tx.update(stockOrders).set({ state: 'sold' }).where(eq(stockOrders.orderId, order.operationId))
  return prior?.allocation
}

export async function cancelStock(tx: Pick<Transaction, 'update'>, orderId: string) {
  await tx.update(stockOrders).set({ state: 'cancelled' }).where(eq(stockOrders.orderId, orderId))
}

function sameChange(a: StockChange, b: StockChange) {
  return a.service === b.service && a.previous === b.previous && a.scan === b.scan && isDeepStrictEqual(byProduct(a.items), byProduct(b.items))
}

async function saveReservation(
  tx: Transaction, input: StockChange, prior: Prior, allocation: BatchAllocation[], next: number,
  stamp?: { owner: string; updatedAt: string },
) {
  const claims = reserveClaims(prior, allocation, next)
  const value = { change: { ...input, ...stamp, claims }, allocation }
  await tx.insert(stockOrders).values({ orderId: input.orderId, state: 'open', ...value })
    .onConflictDoUpdate({ target: stockOrders.orderId, set: value })
  return { command: input.command, allocation }
}

// Older holds may predate tracking for one or more products. Only the saved
// lines can claim missing units, and no existing pick can move or lose priority.
export async function reserveHeldStock(tx: Transaction, held: Held, command: string, day: string, now: Date) {
  const { operationId: orderId, items } = held
  const prior = await existing(tx, orderId)
  if (prior && prior.state !== 'open') throw new StockError('This reservation is already closed.')
  const { batches, next } = await availability(tx, day, orderId)
  const menu = await readMenu(tx)
  const { products } = menu
  // A cashier can remove an archived made-to-order line before charging.
  // Checkout still verifies the actual order against the active menu.
  const archived = new Set(products.filter(p => !p.active && !requiresStock(p)).map(p => p.id))
  const tracked = stockItems(items.filter(item => !archived.has(item.productId)), batches, products)
  const previous = prior?.allocation ?? []
  const allocation = allocate(tracked, batches, previous)
  if (previous.some(pick => !allocation.some(line => isDeepStrictEqual(line, pick)))) {
    throw new StockError('Reserved stock does not match the held order.')
  }
  await checkSaleMaterials(tx, items, menu, now, allocation)
  if (allocation.length === previous.length) return
  const input = { orderId, command, items, previous: prior?.change.command }
  await saveReservation(tx, input, prior, allocation, next)
}

async function reserve(tx: Transaction, input: StockChange, day: string, sold: Closed, actor: string, now: Date) {
  const prior = await existing(tx, input.orderId)
  checkCartEdit(prior, input, actor)
  if (await find(tx, input.orderId) || await sold(tx, input.orderId) || (prior && prior.state !== 'open')) {
    if (input.service) throw staleCart()
    throw new StockError('This order is already held or closed.')
  }
  if (prior?.change.command === input.command) {
    if (!sameChange(prior.change, input)) throw new StockError('This stock update ID was already used.')
    return { command: input.command, allocation: prior.allocation }
  }
  checkClaim(prior?.change.payment ?? cleared, now)
  if (prior?.change.command !== input.previous) throw new StockError('The reservation changed. Reopen the order.')
  const { batches, next } = await availability(tx, day, input.orderId)
  const tracked = stockItems(input.items, batches, (await readMenu(tx)).products)
  const allocation = allocate(tracked, batches, prior?.allocation ?? [], input.scan)
  return saveReservation(tx, input, prior, allocation, next, { owner: actor, updatedAt: now.toISOString() })
}

export function stockStore(db: PgliteDatabase, day: () => string, sold: Closed, clock = () => new Date()) {
  return {
    read: () => db.transaction(async tx => {
      const { products } = await readMenu(tx)
      return summarizeStock((await availability(tx, day())).batches, products)
    }),
    reserve: (input: StockChange, actor = 'local-demo') => write(db, tx => reserve(tx, input, day(), sold, actor, clock())),
  }
}
