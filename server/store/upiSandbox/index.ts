import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { CompanyError } from '../../../shared/company'
import { sandboxUpiStart, sandboxUpiDecision, type SandboxUpiView } from '../../../shared/upiSandbox'
import type { Checkout } from '../../../shared/contracts'
import type { SandboxUpiService } from '../../ports/upiSandbox'
import { write } from '../activity/context'
import { automaticBilling } from '../billing/automatic'
import { renewVerifiedCart } from '../cartClaims'
import { checkout } from '../checkout'
import { requireOwner } from '../ownerAccess'
import { activePaymentSettings } from '../paymentSettings/counter'
import { checkSandboxScope, requireSandboxCashier, verifySandboxSession } from './access'
import { attemptById, outletAttempts, storeAttempt, type Reader } from './attempts'
import { agreedCheckout, priceBill, requireFreeBill, sameBill } from './bill'
import { providerOutcome, setSandboxOutcome, type ReadOutcome } from './provider'
import { sandboxStatus, view } from './status'

type Clock = () => Date

async function lookup(tx: Reader, id: string, actor?: string) {
  const attempt = await attemptById(tx, id)
  if (!attempt) throw new CompanyError('This sandbox UPI reference was not found.', 400)
  const { scope } = await activePaymentSettings(tx)
  checkSandboxScope(attempt.owner, attempt.scope, scope, actor)
  return attempt
}

function start(db: PgliteDatabase, clock: Clock, read: ReadOutcome): SandboxUpiService['begin'] {
  return (raw, user) => write(db, async tx => {
    const input = sandboxUpiStart.parse(raw)
    const actor = await requireSandboxCashier(tx, user)
    const state = await activePaymentSettings(tx)
    const now = clock()
    const previous = await attemptById(tx, input.id)
    if (previous) {
      checkSandboxScope(previous.owner, previous.scope, state.scope, actor)
      sameBill(previous, input.order)
      const status = await sandboxStatus(read, tx, previous, now)
      verifySandboxSession()
      return view(previous, status)
    }
    if (state.policy.gateway !== 'simulated') throw new CompanyError('Enable Simulated gateway in Payment Settings first.', 409)
    await requireFreeBill(read, tx, input.order.operationId, now)
    const attempt = await priceBill(tx, input, actor, state.scope, now)
    await storeAttempt(tx, attempt)
    verifySandboxSession()
    return view(attempt, 'pending')
  })
}

function finish(db: PgliteDatabase, clock: Clock, read: ReadOutcome): SandboxUpiService['finish'] {
  return async (id, user) => {
    const attempt = await db.transaction(async tx => lookup(tx, id, await requireSandboxCashier(tx, user)))
    const sale = await checkout(db, agreedCheckout(attempt), clock, user.username, automaticBilling, async (tx, input, now) => {
      const actor = await requireSandboxCashier(tx, user)
      const current = await lookup(tx, id, actor)
      if (await sandboxStatus(read, tx, current, now) !== 'confirmed') {
        throw new CompanyError('A confirmed sandbox UPI payment is required to finish checkout.', 409)
      }
      if (input.operationId !== current.order.operationId) throw new CompanyError('The verified bill changed.', 409)
      await renewVerifiedCart(tx, current.order, actor, now)
    })
    verifySandboxSession()
    return sale
  }
}

function resolve(
  db: PgliteDatabase, clock: Clock, read: ReadOutcome,
): Pick<SandboxUpiService, 'cancel' | 'simulate'> {
  function decide(id: string, outcome: 'confirmed' | 'failed' | 'cancelled', user: Parameters<SandboxUpiService['cancel']>[1]) {
    return write(db, async tx => {
      const cancel = outcome === 'cancelled'
      const actor = cancel ? await requireSandboxCashier(tx, user) : await requireOwner(tx, user)
      const attempt = await lookup(tx, id, cancel ? actor : undefined)
      const now = clock()
      const prior = await sandboxStatus(read, tx, attempt, now)
      if (prior === outcome || (cancel && prior === 'expired')) { verifySandboxSession(); return view(attempt, prior) }
      if (prior !== 'pending') throw new CompanyError('This sandbox UPI payment has already reached ' + prior + ' status.', 409)
      await setSandboxOutcome(tx, attempt, actor, outcome, now)
      verifySandboxSession()
      return view(attempt, outcome)
    })
  }
  return {
    cancel: (id, user) => decide(id, 'cancelled', user),
    simulate: (input, user) => {
      const { id, outcome } = sandboxUpiDecision.parse(input)
      return decide(id, outcome, user)
    },
  }
}

export function sandboxUpiStore(db: PgliteDatabase, clock: Clock, read: ReadOutcome = providerOutcome): SandboxUpiService {
  return {
    available: user => db.transaction(async tx => {
      await requireSandboxCashier(tx, user)
      const state = await activePaymentSettings(tx)
      verifySandboxSession()
      return { enabled: state.policy.gateway === 'simulated' }
    }),
    begin: start(db, clock, read), finish: finish(db, clock, read), ...resolve(db, clock, read),
    status: (id, user) => db.transaction(async tx => {
      const attempt = await lookup(tx, id, await requireSandboxCashier(tx, user))
      const result = view(attempt, await sandboxStatus(read, tx, attempt, clock()))
      verifySandboxSession()
      return result
    }),
    list: (user, id) => db.transaction(async tx => {
      await requireOwner(tx, user)
      const { scope } = await activePaymentSettings(tx)
      const attempts = id ? [await lookup(tx, id)] : await outletAttempts(tx, scope)
      const now = clock()
      const result: SandboxUpiView[] = []
      for (const attempt of attempts) result.push(view(attempt, await sandboxStatus(read, tx, attempt, now)))
      verifySandboxSession()
      return result
    }),
  }
}

export function rejectOtherSandboxTender(tx: Reader, input: Checkout, now: Date) {
  return requireFreeBill(providerOutcome, tx, input.operationId, now)
}
