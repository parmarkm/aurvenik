import { randomUUID } from 'node:crypto'
import type { PreorderAction, PreorderPolicy } from '../shared/preorders'
import type { PickupDraft } from '../shared/preorders/counter'
import type { openStore } from '../server/store'
import { billingOwner } from './billingFixture'
import { cashier, practice } from './posSetup'

export async function configure(store: Awaited<ReturnType<typeof openStore>>, edit: (value: PreorderPolicy) => void) {
  const settings = store.preorderSettings
  const { companyId, outletId, revision, directoryRevision, policy } = await settings.read(billingOwner)
  edit(policy)
  const command = { id: randomUUID(), reason: 'Practice shift', companyId, outletId, revision, directoryRevision, policy }
  return settings.save({ ...command, proof: (await settings.review(command, billingOwner)).proof }, billingOwner)
}

export async function pickupFixture(grants: PreorderAction[] = ['book', 'fulfil', 'cancel', 'pickup'], dir?: string) {
  const team = await practice(dir)
  await team.approve()
  const { store } = team
  await configure(store, policy => {
    policy.address = policy.pin = false
    policy.grants.cashier = grants
  })
  const service = store.pickups
  const draft = async (change: PickupDraft['change']) => {
    const { revision, companyId, outletId } = await service.read(cashier)
    return { change, revision, companyId, outletId, id: randomUUID() }
  }
  const book = (quantity = 2) => draft({
    kind: 'book', items: [{ productId: 'bread', quantity }],
    buyer: { name: 'Practice buyer', state: '27', consent: 'DPDP-1' }, readyAt: '2026-12-22T10:30:00.000Z',
  })
  const proposal = async (input: PickupDraft) => ({ ...input, proof: (await service.review(input, cashier)).proof })
  return { ...team, service, draftPickup: draft, book, prepare: proposal }
}
