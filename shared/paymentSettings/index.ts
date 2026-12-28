import { z } from 'zod'
import type { Checkout } from '../contracts'

export const paymentMethods = ['cash', 'upi', 'card'] as const
export const methodNames = { cash: 'Cash', upi: 'UPI', card: 'Card' } as const
const method = z.enum(paymentMethods)
type Method = z.infer<typeof method>

const methods = z.array(method).max(3).refine(items => new Set(items).size === items.length)
  .transform(items => paymentMethods.filter(key => items.includes(key)))
const rules = z.strictObject({ enabled: methods, default: method, split: methods }).refine(
  rules => rules.enabled.includes(rules.default) && rules.split.every(method => rules.enabled.includes(method)),
  'Choose an enabled default and use enabled methods for split payments.',
)
export type ChannelPayments = z.infer<typeof rules>
export const paymentPolicy = z.strictObject({
  dineIn: rules, takeaway: rules, demandDraft: z.boolean(), gateway: z.enum(['off', 'simulated']),
})
export const paymentSettingsCommand = z.strictObject({
  id: z.uuid(), scope: z.union([z.literal('counter'), z.uuid()]), revision: z.int32().nonnegative(), policy: paymentPolicy,
})
export type PaymentPolicy = z.infer<typeof paymentPolicy>
export type PaymentSettingsCommand = z.infer<typeof paymentSettingsCommand>
export type PaymentSettingsView = Pick<PaymentSettingsCommand, 'scope' | 'revision' | 'policy'> & { outlet?: string }

const standard = (): ChannelPayments => ({ enabled: [...paymentMethods], default: 'cash', split: [...paymentMethods] })
export const defaultPaymentPolicy = (): PaymentPolicy => ({
  dineIn: standard(), takeaway: standard(), demandDraft: false, gateway: 'off',
})
export type CounterPayments = Pick<PaymentPolicy, 'dineIn' | 'takeaway'>

export function channelPayments(config: CounterPayments, service: Checkout['service']) {
  return service === 'Dine in' ? config.dineIn : config.takeaway
}

export function paymentModeIssue(rules: ChannelPayments, tender: Checkout['tender']) {
  const chosen: Method[] = tender ? paymentMethods.filter(method => (tender[method] ?? 0) > 0) : ['cash']
  if (chosen.some(method => !rules.enabled.includes(method))) {
    return 'Payment method unavailable for this order type. Check the latest payment options.'
  }
  if (chosen.length > 1 && chosen.some(method => !rules.split.includes(method))) {
    return 'Payment method unavailable for this split. Use the allowed split methods.'
  }
}
