import { randomUUID } from 'node:crypto'
import type { openStore } from '../server/store'
import { prepareSites } from './sites-fixture'

export const operator = 'fixture-owner'
export const kitchenClock = () => new Date('2026-12-13T09:00:00Z')

export async function mapCounter(store: Awaited<ReturnType<typeof openStore>>) {
  await store.directory.setup({ operationId: randomUUID(), username: operator, password: randomUUID() })
  const { company, bakery, cafe } = await prepareSites(store)
  await store.workforce.save({
    id: randomUUID(), directoryRevision: 1, companyId: company.id, revision: 0,
    change: { kind: 'mapping', mapping: { bakeryId: bakery.id, outletId: cafe.id } },
  }, operator)
  return cafe
}

export function kitchenOrder(label = 'Table 4', productId = 'coffee') {
  const operationId = randomUUID()
  const items = [{ productId, quantity: 2 }]
  const basket = { operationId, items, menuRevision: 0, service: 'Dine in' as const }
  const cancel = (expectedRevision = 0) => ({ operationId: randomUUID(), orderId: operationId, expectedRevision })
  const amendment = { ...cancel(), productId, quantity: 1 }
  return { basket, hold: { ...basket, label }, cancel, amendment, orderId: operationId }
}
