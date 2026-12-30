import { matchReview } from '../../shared/readiness'
import { createHash } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import type { Checkout } from '../../shared/contracts'
import type { ReadinessQuery, SaleReadiness } from '../../shared/readiness'
import { MenuError, type MenuData } from '../../shared/products'
import { StockError } from '../../shared/stock'
import { DirectoryError } from '../../shared/directory'
import { CartError } from '../../shared/carts'
import { HoldError } from '../../shared/holds'
import { sessionCurrent } from '../operator'
import { byProduct, staleCart } from './cartChecks'
import { tradingSchedule } from './closingSettings'
import { find } from './holdRows'
import { authorize, denied, holdOutlet } from './counterAccess'
import { checkClaim, cleared } from './paymentClaim'
import { readMenu } from './products'
import { reviewMaterials } from './saleMaterials'
import { saleExists } from './saleRows'
import { checkStock, heldAllocation } from './stock'
import { tradingWindow } from './tradingDay'

type Tx = Pick<PgliteDatabase, 'select' | 'selectDistinctOn' | 'insert' | 'update' | 'execute'>
type Row = Awaited<ReturnType<typeof find>> | undefined

async function allocation(
  tx: Tx, menu: MenuData, input: ReadinessQuery, actor: string, now: Date, row: Row, preview: boolean,
) {
  const day = tradingWindow(now, '00:00').day
  if (row) {
    if (!row.held || row.state !== 'active') throw staleCart()
    const held = row.held
    if ((input.holdRevision !== undefined && (held.revision ?? 0) !== input.holdRevision)
      || (held.revision && (input.service !== held.service || !isDeepStrictEqual(byProduct(held.items), byProduct(input.items))))) {
      throw new HoldError('The kitchen ticket changed. Resume the current order before taking payment.', 409)
    }
    if (preview) checkClaim(row, now, input.claimId)
    return (await heldAllocation(tx, held, day, now, true)).allocation
  }
  if (input.holdRevision !== undefined) throw staleCart()
  const cart = await checkStock(tx, input, day, menu, actor)
  if (preview) checkClaim(cart?.change.payment ?? cleared, now, input.claimId)
  return cart?.allocation
}

async function checkedMenu(tx: Tx, input: ReadinessQuery) {
  const menu = await readMenu(tx)
  if (menu.revision !== (input.menuRevision ?? 0)) throw new MenuError('The menu changed. Review the current total.', 412)
  if (input.items.some(item => !menu.products.some(p => p.id === item.productId))) {
    throw new MenuError('Unknown product in cart.', 400)
  }
  if (input.items.some(item => !menu.products.some(p => p.id === item.productId && p.active))) {
    throw new MenuError('Remove archived or unavailable items before checkout.', 412)
  }
  return menu
}

async function assess(
  tx: Tx, input: ReadinessQuery, actor: string, now: Date, preview: boolean,
): Promise<SaleReadiness> {
  const row = await find(tx, input.operationId)
  const outlet = row ? row.outlet : await holdOutlet(tx)
  await authorize(tx, actor, outlet)
  if (await saleExists(tx, input.operationId)) throw staleCart()
  const menu = await checkedMenu(tx, input)
  const batches = await allocation(tx, menu, input, actor, now, row, preview)
  const { decisions, issues } = await reviewMaterials(tx, input.items, menu, now, batches)
  if (!sessionCurrent()) denied()
  if (issues.length) return { version: 1, status: 'blocked', issues }
  if (!decisions.length) return { version: 1, status: 'ready', issues }
  const { current } = await tradingSchedule(tx, now)
  const items = input.items.map(i => [i.productId, i.quantity]).sort()
  const version = row ? [row.sequence, row.held?.revision ?? 0, row.held?.cartCommand] : input.cartCommand
  const exact = decisions.map(({ productId, recipeRevision, clearance }) =>
    [productId, recipeRevision, clearance.installationId, clearance.decisionRevision, clearance.operationId])
  const scope = [1, actor, outlet, current.day, input.operationId, version, input.service, items, menu.revision, exact]
  const reviewRef = createHash('sha256').update(JSON.stringify(scope)).digest('hex')
  return { version: 1, status: 'ready', issues, reviewRef }
}

export function readinessService(db: PgliteDatabase, clock: () => Date) {
  return async (input: ReadinessQuery, actor = 'local-demo'): Promise<SaleReadiness> => {
    try {
      const result = await db.transaction(tx => assess(tx, input, actor, clock(), true),
        { accessMode: 'read only', isolationLevel: 'repeatable read' })
      if (!sessionCurrent()) denied()
      return result
    } catch (error) {
      if (error instanceof DirectoryError || error instanceof CartError || error instanceof HoldError ||
        error instanceof MenuError) throw error
      if (error instanceof StockError) return { version: 1, status: 'blocked',
        issues: [{ reason: 'STALE', message: error.message }] }
      return { version: 1, status: 'unavailable', issues: [] }
    }
  }
}

export async function requireReadiness(tx: Tx, input: Checkout, actor: string, now: Date, settling = false) {
  if (settling) {
    const row = await find(tx, input.operationId)
    if (row?.held) {
      if (row.held.cartCommand && !input.claimId) throw staleCart()
      checkClaim(row, now, input.claimId)
    }
  }
  matchReview(await assess(tx, input, actor, now, false), input.reviewRef)
}
