import type { PgliteDatabase } from 'drizzle-orm/pglite'
import type { Checkout, Sale } from '../../../shared/contracts'
import { memberDiscountRequest } from '../../../shared/memberDiscount'
import { receiptTender } from '../../../shared/tender'
import { StockError } from '../../../shared/stock'
import { sessionCurrent } from '../../operator'
import { readCompany } from '../company'
import { denied, holdOutlet } from '../counterAccess'
import { readDirectory } from '../staffDirectoryRows'
import { digest } from './checks'
import { memberPrice } from './discount'
import { queueReward } from './journal'

type Writer = Pick<PgliteDatabase, 'select' | 'selectDistinctOn' | 'execute' | 'insert' | 'update'>
type Context = Pick<Parameters<typeof memberPrice>[1], 'checks' | 'entitlements' | 'source' | 'clock'>
type Decision = Awaited<ReturnType<typeof memberPrice>>

function reviewInput(input: Checkout) {
  const { member, service, operationId, cartCommand, menuRevision, items } = input
  if (!member || input.customer) denied()
  const parsed = memberDiscountRequest.safeParse({
    basket: { service, operationId, cartCommand, menuRevision, items, holdRevision: member.holdRevision },
    reviewRef: member.reviewRef, previousQuote: member.quoteRef,
  })
  if (!parsed.success) throw new StockError('Review this membership and order again.')
  return parsed.data
}

function receiptFor(input: Checkout, now: Date, { facts, quote }: Decision) {
  const { member, primary } = facts
  const { total, lifetime, extra } = quote
  const { rateBps, original, saving, payable } = total
  const membership: NonNullable<Sale['membership']> = {
    maskedCard: 'NUARK-•••' + member.card.slice(-3), wallet: member.card === primary.card ? 'primary' : 'family',
    rateBps, original, saving, lifetime, extra,
  }
  const tender = receiptTender({ total: payable, tender: input.tender })
  if (!tender || payable <= 0) throw new StockError('Payment amounts must match the member total.')
  const lines = total.lines.map(({ productId, name, quantity, price, saving: discount }) =>
    ({ productId, name, quantity, price, discount }))
  return { createdAt: now.toISOString(), service: input.service, membership, lines,
    total: payable, ...(input.tender && { tender }) }
}

async function authority(tx: Writer, actor: string, session?: string) {
  if (!session || !sessionCurrent()) denied()
  const user = (await readDirectory(tx)).accounts.find(row => row.active && row.username === actor)
  const company = await readCompany(tx)
  const outletId = await holdOutlet(tx)
  if (!user || !outletId || !company) denied()
  return { location: { companyId: company.id, outletId }, sessionScope: digest(actor, user.role, session) }
}

export function authorizeMemberPayment(context: Context) {
  return async (tx: Writer, input: Checkout, actor: string, now: Date, session?: string) => {
    const access = await authority(tx, actor, session)
    const decision = await memberPrice(tx, {
      ...context, ...access, actor, input: reviewInput(input), claimId: input.claimId,
    })
    const { quote, facts } = decision
    const receipt = receiptFor(input, now, decision)
    const current = () => {
      if (!sessionCurrent() || context.clock().getTime() >= facts.expires) denied()
    }
    current()
    return {
      receipt,
      record: async (sale: Sale) => {
        current()
        await queueReward(tx, {
          operation: sale.operationId, receipt: sale.number, wallet: facts.wallet, month: facts.month,
          extra: quote.extra, proof: quote.quoteRef, net: quote.total.gst?.eligibleNet,
        })
      },
    }
  }
}
