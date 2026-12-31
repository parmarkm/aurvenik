import { randomUUID } from 'node:crypto'
import type { DiscountSource } from '../server/ports/discounts'
import type { openStore } from '../server/store'
import { billingClock } from './billingFixture'

type Store = Awaited<ReturnType<typeof openStore>>
export const reference = randomUUID()
export const testDiscount = async ({ scope }: Parameters<DiscountSource>[0]) => ({
  scope, reference, rateBps: 1300, productIds: ['coffee'], expiresAt: billingClock().getTime() + 86_400_000,
})

export async function price(store: Store, id: string, price: number) {
  const { revision, products } = await store.menu.read()
  const product = products.find(p => p.id === id)!
  await store.menu.save({ operationId: randomUUID(), revision, product: { ...product, price } })
}
