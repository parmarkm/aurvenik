import { reviewed, stockCoffee } from './cleared-sale'
import { randomUUID } from 'node:crypto'
import type { Checkout } from '../shared/contracts'
import type { openStore } from '../server/store'
import { preparePracticeStock } from '../server/store/practiceStock'

type Store = Awaited<ReturnType<typeof openStore>>

export function practiceOrder(service: Checkout['service'] = 'Takeaway'): Checkout {
  return {
    operationId: randomUUID(),
    service,
    items: [{ productId: 'coffee', quantity: 1 }, { productId: 'bread', quantity: 1 }],
  }
}

export async function reservePracticeOrder(store: Store, order: Pick<Checkout, 'operationId' | 'items'>) {
  await preparePracticeStock(store)
  return store.stock.reserve({ orderId: order.operationId, command: randomUUID(), items: order.items })
}

export async function payPracticeOrder(store: Store, order: Checkout) {
  await reservePracticeOrder(store, order)
  await stockCoffee(store, 1)
  Object.assign(order, await reviewed(store, order))
  return store.checkout(order)
}
