import { stockCoffee } from './cleared-sale'
import { randomUUID } from 'node:crypto'
import { expect, onTestFinished } from 'vitest'
import type { RecoverCart } from '../shared/carts'
import { receiveBreadIngredients } from './bakery-store'
import { openStore } from '../server/store'

export const cashier = { username: 'sam', admin: false }
export const admin = { username: 'owner', admin: true }
export const coffee = { productId: 'coffee', quantity: 2 }
export const bread = { productId: 'bread', quantity: 1 }
export const service = 'Takeaway' as const
export const conflict = { statusCode: 409, message: expect.stringMatching(/^This cart/) }
export const clock = () => new Date('2026-12-18T09:00:00Z')
export type Store = Awaited<ReturnType<typeof openStore>>
export type Cart = { orderId: string; command: string; items: typeof coffee[] }

export function request(items = [coffee]) {
  return { orderId: randomUUID(), command: randomUUID(), service, items }
}

export function recover(cart: Pick<Cart, 'orderId' | 'command'>): RecoverCart {
  return { orderId: cart.orderId, previous: cart.command, command: randomUUID() }
}

export function payment(cart: Cart) {
  return { operationId: cart.orderId, items: cart.items, cartCommand: cart.command, menuRevision: 0, service }
}

export async function setup(time = clock) {
  const store = await openStore(undefined, time)
  onTestFinished(() => store.close())
  return store
}

export async function loaf(store: Store) {
  await receiveBreadIngredients(store)
  await stockCoffee(store, coffee.quantity)
  const movement = () => ({ operationId: randomUUID(), quantity: 1 })
  const batch = await store.batches.save({
    ...movement(), productId: 'bread', menuRevision: 0, recipeRevision: 1, manufactured: '2026-12-18', days: 1,
  })
  await store.batches.complete(batch.number, 1)
  await store.batches.dispatch(batch.number, movement())
  await store.batches.receive(batch.number, movement())
  const cart = { ...request([bread, coffee]), scan: batch.number }
  const { allocation } = await store.stock.reserve(cart, cashier.username)
  return { cart, allocation }
}
