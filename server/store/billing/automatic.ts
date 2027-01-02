import { randomUUID } from 'node:crypto'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import type { Checkout, Sale } from '../../../shared/contracts'
import { CompanyError } from '../../../shared/company'
import { automaticIssue, type PosPolicy } from '../../../shared/posBilling'
import { hasStaffPermission } from '../../../shared/staff'
import { StockError } from '../../../shared/stock'
import { currentOperator, sessionCurrent } from '../../operator'
import { lockBooks } from '../books'
import { makeReceipt } from '../checkout'
import { readDirectory } from '../staffDirectoryRows'
import { readMenu } from '../products'
import { activePolicy } from './pos'
import { post } from './post'
import { counterSnapshot } from './review'
import { lockBilling, type Reader, type Writer } from './rows'

function denied(): never {
  throw Object.assign(new Error('Sign in to the counter and review the order again.'), { statusCode: 403 })
}

function verify() {
  if (!sessionCurrent()) denied()
}

async function authorizeCounter(tx: Reader, actor: string) {
  verify()
  const current = currentOperator()
  if (!actor.trim() || (current !== undefined && current !== actor)) denied()
  const directory = await readDirectory(tx)
  if (!directory.revision) return
  const account = directory.accounts.find(row => row.username === actor && row.active)
  if (!account || !hasStaffPermission(account.role, 'counter')) denied()
}

// Keep private billing facts off the public checkout response. A known
// validation failure leaves the basket editable. Infrastructure errors must
// still take the normal uncertain-outcome retry path.
function reject(error: unknown): never {
  if (!(error instanceof CompanyError || error instanceof RangeError)) throw error
  if (error.message === 'Separate taxable lines from exempt or nil-rated supplies.') {
    throw new StockError('Split taxable and exempt or nil-rated items into separate bills before taking cash.')
  }
  if (/^Set up the (UPI|card) clearing account/.test(error.message)) throw new StockError(error.message)
  throw new StockError('POS billing needs attention. Ask the Owner to check the approved items, GST rules and open period before taking cash.')
}

function prepare(context: Awaited<ReturnType<typeof counterSnapshot>>, policy: PosPolicy, sale: Sale) {
  if (sale.lines.length > 30) throw new StockError('POS billing allows up to 30 distinct items. Split this order before taking cash.')
  const products = new Set(policy.config.items.map(item => item.productId))
  const missing = sale.lines.find(line => !products.has(line.productId))
  if (missing) throw new StockError('Ask the Owner to approve ' + missing.name + ' for POS billing before taking cash.')
  return automaticIssue(context, policy, sale, randomUUID())
}

type Receipt = Omit<Sale, 'number' | 'operationId'>
type PrepareMember = (tx: Writer, input: Checkout, actor: string, now: Date) => Promise<Receipt>

// No number, stock, journal, approval or receipt is reserved by preflight.
export async function reviewCounterPayment(
  tx: Reader, now: Date, input: Checkout, actor: string, prepareReceipt?: () => Promise<Receipt>,
) {
  const policy = await activePolicy(tx)
  if (!policy && !input.tender && !input.member) return
  await authorizeCounter(tx, actor)
  const member = input.member && await prepareReceipt?.()
  if (input.member && !member?.membership) throw new StockError('Review the member discount again before payment.')
  if (!policy) {
    if (!member) makeReceipt(input, now, await readMenu(tx))
    return verify()
  }
  try {
    const context = await counterSnapshot(tx, now, policy)
    const receipt = member ?? makeReceipt(input, now, context.menu)
    prepare(context, policy, { ...receipt, number: 0, operationId: input.operationId })
    verify()
  } catch (error) { reject(error) }
}

export function checkCounterBilling(
  db: PgliteDatabase, clock: () => Date, input: Checkout, actor: string, prepareMember?: PrepareMember,
) {
  return db.transaction(tx => {
    const now = clock()
    const prepareReceipt = prepareMember && (() => prepareMember(tx, input, actor, now))
    return reviewCounterPayment(tx, now, input, actor, prepareReceipt)
  }, { accessMode: 'read only', isolationLevel: 'repeatable read' })
}

// Only fresh counter settlements enter this operation. Billing's own direct
// sales and manual conversions never request another issue.
export async function automaticBilling(tx: Writer, sale: Sale, actor: string) {
  const policy = await activePolicy(tx)
  if (!policy) return
  await authorizeCounter(tx, actor)
  await tx.execute(lockBilling)
  await lockBooks(tx)
  try {
    const state = await counterSnapshot(tx, new Date(sale.createdAt), policy)
    const context = { ...state, receipt: sale, info: policy.info }
    const { draft, preview, fiscal } = prepare(context, policy, sale)
    await post(tx, draft, actor, context, { ...preview, batches: sale.batches })
    return { fiscal, receiptInfo: policy.info, verify }
  } catch (error) { reject(error) }
}
