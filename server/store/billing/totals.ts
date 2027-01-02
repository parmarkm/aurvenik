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

type Review = { query: TotalQuery; actor: string; clock: () => Date; claimId?: string; source?: DiscountSource }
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

type Prices = ReturnType<typeof amounts>
type Allocation = ReturnType<typeof allocateSavings>
type Fiscal = { context: Awaited<ReturnType<typeof counterSnapshot>>; policy: PosPolicy }

function assess(query: TotalQuery, items: Prices, allocation: Allocation, fiscal?: Fiscal, rateBps?: number): Summary {
  try {
    const lines = items.lines.map((line, i) => ({ ...line, ...allocation[i] }))
    const saving = allocation.reduce((sum, line) => sum + line.saving, 0)
    const calculated = fiscal ? previewCounterPrices(fiscal.context, fiscal.policy, query, lines)
      : { lines, payable: items.original - saving }
    return { ...calculated, original: items.original, saving, ...(rateBps && { rateBps }) }
  } catch (error) {
    if (error instanceof RangeError) staleDecision()
    if (!(error instanceof CompanyError)) throw error
    if (error.message === 'Separate taxable lines from exempt or nil-rated supplies.') throw new StockError(error.message)
    throw new StockError('Ask the Owner to check POS billing, approved items, dated GST rules and the open period.')
  }
}

async function pricing(tx: Reader, { query, actor, clock, claimId }: Review) {
  const now = clock()
  const outlet = await reviewBasket(tx, query, actor, now, claimId)
  const entry = await currentPos(tx)
  const { operationId, service, items, cartCommand, holdRevision, menuRevision, discountRef } = query
  const basket = key(actor, outlet, operationId, service, items, cartCommand, holdRevision, menuRevision, entry?.revision)
  if (!entry?.policy) {
    if (discountRef) staleDecision()
    return { scope: basket, prices: amounts(query, now, await readMenu(tx)), fiscal: undefined }
  }
  const policy = entry.policy
  if (outlet && policy.config.siteId !== outlet) denied()
  if (items.length > 30) throw new StockError('Split this order into bills of up to 30 distinct items.')
  const context = await counterSnapshot(tx, now, policy)
  const prices = amounts(query, now, context.menu)
  const scope = key(basket, policy.proof, policy.config.siteId, context.today, context.tax.revision)
  return { scope, prices, fiscal: { context, policy } }
}

async function review(tx: Reader, input: Review) {
  const { query, clock, source } = input
  const { scope, prices, fiscal } = await pricing(tx, input)
  const offer = fiscal ? await discountFor(source, scope, query.discountRef, clock) : undefined
  try {
    const allocation = allocateSavings(prices.lines, offer)
    const summary = assess(query, prices, allocation, fiscal, offer?.rateBps)
    return result(query, fiscal ? key(scope, offer) : scope, summary)
  } catch (error) {
    if (error instanceof RangeError) staleDecision()
    throw error
  }
}

// The caller owns eligibility. Billing owns the live basket, GST and final payable.
type Decision = { rateBps: number; allocation: Allocation; proof: string }
export async function priceAllocated<T extends Decision>(
  tx: Reader, input: Review, decide: (lines: Prices['lines']) => T,
) {
  const { query, clock, source } = input
  const { scope, prices, fiscal } = await pricing(tx, input)
  if (query.discountRef || await discountFor(source, scope, undefined, clock)) staleDecision()
  const decision = decide(prices.lines)
  if (decision.allocation.length !== prices.lines.length || decision.allocation.some(({ saving }, i) =>
    !Number.isSafeInteger(saving) || saving < 0 || saving > prices.lines[i].original)) staleDecision()
  const summary = assess(query, prices, decision.allocation, fiscal, decision.rateBps)
  const total = result(query, key(scope, decision.proof), summary)
  return { total: { ...total, rateBps: decision.rateBps }, decision }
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
