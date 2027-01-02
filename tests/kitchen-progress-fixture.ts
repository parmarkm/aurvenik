import { randomUUID } from 'node:crypto'
import { expect, onTestFinished } from 'vitest'
import type { KitchenAction, KitchenApproval, KitchenStatus } from '../shared/kitchen/progress'
import type { StaffIdentity } from '../shared/staff'
import { openStore } from '../server/store'
import { payReviewed, stockCoffee } from './cleared-sale'
import { kitchenClock, kitchenOrder, mapCounter, operator } from './hold-cancellation-fixture'

export const owner = { username: operator, role: 'admin' } as const
export const cook = { username: 'practice-cook', role: 'chef' } as const
export const barista = { username: 'practice-barista', role: 'cashier' } as const
export const forbidden = { statusCode: 403 }
export const conflict = { statusCode: 409 }

export function approval(status: KitchenStatus, action: KitchenAction): KitchenApproval {
  expect(status.next).toBe(action)
  expect(status.proof).toMatch(/^[a-f0-9]{64}$/)
  return { operationId: randomUUID(), number: status.number, proof: status.proof!, action, confirmed: true }
}

export async function practice(directory?: string) {
  const store = await openStore(directory, kitchenClock)
  if (!directory) onTestFinished(store.close)
  const outlet = await mapCounter(store)
  const { holds } = store
  const kitchen = holds.kitchen
  const order = kitchenOrder('Private label')
  await holds.hold(order.hold, operator)
  const read = (user: StaffIdentity = owner) => kitchen.ticket(1, user)
  const confirm = async (action: KitchenAction, user: StaffIdentity = owner) => kitchen.confirm(approval(await read(user), action), user)
  const pay = () => payReviewed(store, order.basket, operator)
  await stockCoffee(store, 6)
  return { store, holds, kitchen, order, outlet, read, confirm, pay }
}

export type Practice = Awaited<ReturnType<typeof practice>>

export async function access({ store }: Practice, user: StaffIdentity, active = true) {
  const { revision } = await store.directory.read()
  const password = randomUUID()
  await store.directory.save({
    revision, ...user, active, operationId: randomUUID(), ...(active && { password }),
  }, operator)
  return { username: user.username, password }
}
