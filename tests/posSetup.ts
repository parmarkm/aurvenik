import type { DiscountSource } from '../server/ports/discounts'
import { reviewed } from './cleared-sale'
import { randomUUID } from 'node:crypto'
import { onTestFinished } from 'vitest'
import { openStore } from '../server/store'
import { rulesFor, type PosConfig, type PosDraft } from '../shared/posBilling'
import { billingClock, billingOwner as owner, setupBilling } from './billingFixture'

export const cashier = { username: 'sam', role: 'cashier' } as const

export function order(...products: string[]) {
  const items = products.map(productId => ({ productId, quantity: 1 }))
  return { operationId: randomUUID(), service: 'Takeaway' as const, items }
}

async function start(dir?: string, sandbox = false, discounts?: DiscountSource) {
  let now = billingClock()
  const store = await openStore(dir, () => now, true, undefined, sandbox, discounts)
  const setup = await store.directory.setup({ username: owner.username, password: randomUUID(), operationId: randomUUID() })
  await store.directory.save({
    operationId: randomUUID(), revision: setup.revision, ...cashier, active: true, password: randomUUID(),
  }, owner.username)
  const advance = (days: number) => { now = new Date(billingClock().getTime() + days * 86400000) }
  return { store, advance, ...await setupBilling(store) }
}

export async function practice(dir?: string, sandbox = false, discounts?: DiscountSource) {
  const context = await start(dir, sandbox, discounts)
  const { store, cafe, company } = context
  if (!dir) onTestFinished(() => store.close())
  const pos = store.posBilling
  const view = await pos.read(owner)
  const siteId = cafe.id
  const items = ['coffee', 'bread', 'latte'].map(productId =>
    ({ productId, ruleId: rulesFor(view, siteId, productId)[0].id }))
  const config = { siteId, items, supplierAddress: 'Example Lane', fssai: '12345678901234' }
  async function propose(value: PosConfig | null = config) {
    const { revision } = await pos.read(owner)
    const draft: PosDraft = { id: randomUUID(), companyId: company.id, revision, config: value }
    const { proof } = await pos.preview(draft, owner)
    return { ...draft, proof }
  }
  const approve = async (value: PosConfig | null = config) => pos.save(await propose(value), owner)
  const orders = new Map<string, ReturnType<typeof reviewed>>()
  const pay = async (input = order('coffee')) => {
    if (input.items.some(row => row.productId === 'bread')) {
      await store.stock.reserve({ orderId: input.operationId, command: randomUUID(), items: input.items }, cashier.username)
    }
    // Preserve the original review, even if the account or menu changes later.
    const review = orders.get(input.operationId) ?? reviewed(store, input, cashier.username)
    orders.set(input.operationId, review)
    return store.checkout({ ...input, reviewRef: (await review).reviewRef }, cashier.username)
  }
  return { ...context, pos, config, pay, propose, approve }
}
