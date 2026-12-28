import type { Checkout } from '../../../shared/contracts'
import { channelPayments, defaultPaymentPolicy, paymentModeIssue } from '../../../shared/paymentSettings'
import { StockError } from '../../../shared/stock'
import { readMapping } from '../workforce'
import { currentPaymentPolicy, type Reader } from './rows'

export async function activePaymentSettings(tx: Reader) {
  const scope = (await readMapping(tx))?.outletId ?? 'counter'
  const existing = await currentPaymentPolicy(tx, scope)
  return { scope, revision: existing?.revision ?? 0, policy: existing?.policy ?? defaultPaymentPolicy() }
}

export async function checkPaymentMode(tx: Reader, { service, tender }: Checkout) {
  const { policy } = await activePaymentSettings(tx)
  const issue = paymentModeIssue(channelPayments(policy, service), tender)
  if (issue) throw new StockError(issue)
}
