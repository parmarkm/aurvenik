import { isDeepStrictEqual } from 'node:util'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { CompanyError } from '../../../shared/company'
import { paymentSettingsCommand, type PaymentSettingsCommand, type PaymentSettingsView } from '../../../shared/paymentSettings'
import { gatewayTest } from '../../../shared/paymentSettings/simulator'
import type { PaymentSettingsService } from '../../ports/paymentSettings'
import { write } from '../activity/context'
import { readSites } from '../sites'
import { requireOwner, verifyOwnerSession } from '../ownerAccess'
import { activePaymentSettings, checkPaymentMode } from './counter'
import { lockPaymentSettings, previousPaymentPolicy, savePaymentPolicy, type Reader } from './rows'
import { simulatedGateway, type GatewaySimulator } from './simulator'

function repeat(prior: NonNullable<Awaited<ReturnType<typeof previousPaymentPolicy>>>, command: PaymentSettingsCommand, actor: string) {
  const { revision, scope, policy } = prior.result
  if (prior.actor !== actor || revision !== command.revision + 1 || scope !== command.scope || !isDeepStrictEqual(policy, command.policy)) {
    throw new CompanyError('This operation belongs to another payment settings approval.', 409)
  }
  verifyOwnerSession()
  return prior.result
}

async function withOutlet(tx: Reader, state: PaymentSettingsView) {
  const site = state.scope === 'counter' ? undefined : (await readSites(tx)).find(row => row.id === state.scope)
  return site ? { ...state, outlet: site.code + ' · ' + site.location } : state
}

function save(db: PgliteDatabase, clock: () => Date): PaymentSettingsService['save'] {
  return (value, user) => write(db, async tx => {
    const command = paymentSettingsCommand.parse(value)
    const actor = await requireOwner(tx, user)
    await lockPaymentSettings(tx)
    const prior = await previousPaymentPolicy(tx, command.id)
    if (prior) return repeat(prior, command, actor)
    const { scope, revision, policy } = await activePaymentSettings(tx)
    if (scope !== command.scope || revision !== command.revision) {
      throw new CompanyError('Payment settings or the outlet changed. Refresh and review again.', 409)
    }
    if (isDeepStrictEqual(policy, command.policy)) throw new CompanyError('These payment settings are already saved.', 409)
    const next = await withOutlet(tx, { scope, revision: revision + 1, policy: command.policy })
    const result = await savePaymentPolicy(tx, command.id, actor, clock().toISOString(), next)
    verifyOwnerSession()
    return result
  })
}

export function paymentSettingsStore(db: PgliteDatabase, clock: () => Date, gateway: GatewaySimulator = simulatedGateway): PaymentSettingsService {
  const read: PaymentSettingsService['read'] = user => db.transaction(async tx => {
    await requireOwner(tx, user)
    const current = await withOutlet(tx, await activePaymentSettings(tx))
    verifyOwnerSession()
    return current
  })
  return {
    read, save: save(db, clock),
    counter: () => db.transaction(async tx => {
      const { policy: { dineIn, takeaway } } = await activePaymentSettings(tx)
      return { dineIn, takeaway }
    }),
    check: input => db.transaction(tx => checkPaymentMode(tx, input)),
    simulate: async (input, user) => {
      if ((await read(user)).policy.gateway !== 'simulated') throw new CompanyError('Save Simulated gateway in Payment Settings first.', 400)
      const result = await gateway(gatewayTest.parse(input))
      verifyOwnerSession()
      return result
    },
  }
}
