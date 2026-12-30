import { isDeepStrictEqual } from 'node:util'
import { CompanyError } from '../../../shared/company'
import type { Checkout } from '../../../shared/contracts'
import type { SandboxUpiStart } from '../../../shared/upiSandbox'
import { reviewCounterPayment } from '../billing/automatic'
import { calendar, makeReceipt, saleExists } from '../checkout'
import { find } from '../holdRows'
import { checkClaim, cleared } from '../paymentClaim'
import { checkPaymentMode } from '../paymentSettings/counter'
import { readMenu } from '../products'
import { requireReadiness } from '../readiness'
import { checkStock } from '../stock'
import { type Attempt, billAttempts, type Reader, type Writer } from './attempts'
import type { ReadOutcome } from './provider'
import { sandboxStatus } from './status'

export function agreedCheckout(attempt: Attempt): Checkout {
  return { ...attempt.order, tender: { upi: attempt.amount } }
}

export async function requireFreeBill(read: ReadOutcome, tx: Reader, operationId: string, now: Date) {
  for (const attempt of await billAttempts(tx, operationId)) {
    const status = await sandboxStatus(read, tx, attempt, now)
    if (status === 'confirmed' || status === 'pending') {
      throw new CompanyError('This bill already has a sandbox UPI payment. Review its status before taking another payment.', 409)
    }
  }
}

export async function priceBill(tx: Writer, input: SandboxUpiStart, actor: string, scope: string, now: Date): Promise<Attempt> {
  const { order } = input
  if (await saleExists(tx, order.operationId) || await find(tx, order.operationId)) {
    throw new CompanyError('Choose an open counter cart for sandbox UPI.', 409)
  }
  const menu = await readMenu(tx)
  const cart = await checkStock(tx, order, calendar.format(now), menu, actor)
  checkClaim(cart?.change.payment ?? cleared, now, order.claimId)
  await requireReadiness(tx, order, actor, now)
  const amount = makeReceipt(order, now, menu).total
  if (!Number.isSafeInteger(amount) || amount <= 0) throw new CompanyError('Choose a bill with a positive total.', 400)
  const expiresAt = new Date(cart!.change.payment!.claimUntil).toISOString()
  const attempt = { ...input, amount, currency: 'INR' as const, owner: actor, scope, createdAt: now.toISOString(), expiresAt }
  await checkPaymentMode(tx, agreedCheckout(attempt))
  await reviewCounterPayment(tx, now, agreedCheckout(attempt), actor)
  return attempt
}

export function sameBill(attempt: Attempt, order: SandboxUpiStart['order']) {
  if (!isDeepStrictEqual(attempt.order, JSON.parse(JSON.stringify(order)))) {
    throw new CompanyError('This sandbox reference belongs to a different cart review.', 409)
  }
}
