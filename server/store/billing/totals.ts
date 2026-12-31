import { createHash } from 'node:crypto'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { allocateSavings } from '../../../modules/pricing/allocation'
import { CompanyError } from '../../../shared/company'
import { totalQuery, type CounterTotal, type TotalQuery } from '../../../shared/counterTotal'
import { previewCounterPrices, type PosPolicy } from '../../../shared/posBilling'
import { StockError } from '../../../shared/stock'
import { sessionCurrent } from '../../operator'
import type { DiscountSource } from '../../ports/discounts'
import { makeReceipt } from '../checkout'
import { denied } from '../counterAccess'
import { reviewBasket } from '../counterBasket'
import { readMenu } from '../products'
import { discountFor, staleDecision } from './discount'
import { currentPos } from './posRows'
import { counterSnapshot } from './review'
import type { Reader } from './rows'

type Review = { query: TotalQuery; actor: string; clock: () => Date; source?: DiscountSource }
type Summary = Omit<CounterTotal, 'version' | 'reviewRef'>

function key(...facts: unknown[]) {
  return createHash('sha256').update(JSON.stringify(facts)).digest('hex')
}

function result(query: TotalQuery, scope: string, value: Summary): CounterTotal {
  const reviewRef = key('total-v1', scope, value)
  if (query.previousReview && query.previousReview !== reviewRef) staleDecision()
  return { version: 1, reviewRef, ...value }
}

function amounts(query: TotalQuery, now: Date, menu: Awaited<ReturnType<typeof readMenu>>) {
  const { lines, total } = makeReceipt(query, now, menu)
  return {
    lines: lines.map(line => ({ ...line, original: line.quantity * line.price })),
    original: total,
  }
}

function assess(
  context: Awaited<ReturnType<typeof counterSnapshot>>, policy: PosPolicy, query: TotalQuery,
  items: ReturnType<typeof amounts>, offer: Awaited<ReturnType<typeof discountFor>>,
): Summary {
  try {
    const allocation = allocateSavings(items.lines, offer)
    const lines = items.lines.map((line, i) => ({ ...line, ...allocation[i] }))
    const calculated = previewCounterPrices(context, policy, query, lines)
    const saving = allocation.reduce((sum, line) => sum + line.saving, 0)
    return { ...calculated, original: items.original, saving, ...(offer && { rateBps: offer.rateBps }) }
  } catch (error) {
    if (error instanceof RangeError) staleDecision()
    if (!(error instanceof CompanyError)) throw error
    if (error.message === 'Separate taxable lines from exempt or nil-rated supplies.') throw new StockError(error.message)
    throw new StockError('Ask the Owner to check POS billing, approved items, dated GST rules and the open period.')
  }
}

async function review(tx: Reader, { query, actor, clock, source }: Review) {
  const now = clock()
  const outlet = await reviewBasket(tx, query, actor, now)
  const entry = await currentPos(tx)
  const { operationId, service, items, cartCommand, holdRevision, menuRevision, discountRef } = query
  const basket = key(actor, outlet, operationId, service, items, cartCommand, holdRevision, menuRevision, entry?.revision)
  if (!entry?.policy) {
    if (discountRef) staleDecision()
    const menu = amounts(query, now, await readMenu(tx))
    const lines = menu.lines.map(line => ({ ...line, saving: 0, eligible: false }))
    return result(query, basket, { lines, saving: 0, original: menu.original, payable: menu.original })
  }
  const policy = entry.policy
  if (outlet && policy.config.siteId !== outlet) denied()
  if (items.length > 30) throw new StockError('Split this order into bills of up to 30 distinct items.')
  const ctx = await counterSnapshot(tx, now, policy)
  const prices = amounts(query, now, ctx.menu)
  const scope = key(basket, policy.proof, policy.config.siteId, ctx.today, ctx.tax.revision)
  const offer = await discountFor(source, scope, discountRef, clock)
  return result(query, key(scope, offer), assess(ctx, policy, query, prices, offer))
}

export function counterTotalStore(db: PgliteDatabase, clock: () => Date, source?: DiscountSource) {
  return async (input: TotalQuery, actor: string) => {
    const parsed = totalQuery.safeParse(input)
    if (!parsed.success) throw new CompanyError('Check the basket and discount reference.', 400)
    const response = await db.transaction(tx => review(tx, { query: parsed.data, actor, clock, source }),
      { accessMode: 'read only', isolationLevel: 'repeatable read' })
    if (!sessionCurrent()) denied()
    return response
  }
}
