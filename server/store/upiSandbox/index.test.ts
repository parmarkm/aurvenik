import { reviewed } from '../../../tests/cleared-sale'
import { randomUUID } from 'node:crypto'
import { expect, test } from 'vitest'
import { billingOwner as owner } from '../../../tests/billingFixture'
import { cashier, order, practice } from '../../../tests/posSetup'
import { claimSeconds } from '../../../shared/holds'
import type { SandboxUpiStart } from '../../../shared/upiSandbox'

type Team = Awaited<ReturnType<typeof practice>>
const other = { username: 'someone', role: 'cashier' } as const

async function enabled() {
  const team = await practice(undefined, true)
  const { store } = team
  const { scope, revision, policy } = await store.paymentSettings.read(owner)
  await store.paymentSettings.save({ id: randomUUID(), scope, revision, policy: { ...policy, gateway: 'simulated' } }, owner)
  return { ...team, sandbox: store.sandboxUpi! }
}

async function manage({ store }: Team): Promise<SandboxUpiStart> {
  const input = order('coffee')
  const { revision: menuRevision } = await store.menu.read()
  const cartCommand = randomUUID()
  const claim = { ...input, cartCommand, claimId: randomUUID(), menuRevision }
  await store.stock.reserve({ orderId: input.operationId, command: cartCommand, items: input.items, service: input.service }, cashier.username)
  Object.assign(claim, await reviewed(store, claim, cashier.username))
  await store.carts.claim(claim, cashier.username)
  return { id: randomUUID(), order: claim }
}

async function fiscal(team: Team) {
  const { policy } = await team.read()
  await team.save({ kind: 'setup', policy: { ...policy!, mapping: { ...policy!.mapping, upi: 'AR.UPI' } } })
  await team.approve()
}

test('PAY-06A–D · verified QR pays the original bill once, including after the claim expires', async () => {
  const team = await enabled()
  const { sandbox, store } = team
  await fiscal(team)
  const before = await store.books.books()
  const input = await manage(team)
  const [first, same] = await Promise.all([sandbox.begin(input, cashier), sandbox.begin(input, cashier)])
  expect(first).toEqual(same)
  expect(first).toMatchObject({ amount: 12000, currency: 'INR', status: 'pending' })
  await expect(sandbox.begin({ ...input, id: randomUUID() }, cashier)).rejects.toThrow('already has')
  await expect(sandbox.status(input.id, owner)).rejects.toMatchObject({ statusCode: 403 })
  await expect(sandbox.status(input.id, other)).rejects.toMatchObject({ statusCode: 403 })
  await expect(sandbox.finish(input.id, cashier)).rejects.toThrow('confirmed')
  await expect(store.checkout(input.order, cashier.username)).rejects.toThrow('already has')
  const outcome = { id: input.id, outcome: 'confirmed' } as const
  await expect(sandbox.simulate(outcome, cashier)).rejects.toMatchObject({ statusCode: 403 })
  expect(await sandbox.simulate(outcome, owner)).toMatchObject({ status: 'confirmed' })
  expect(await sandbox.simulate(outcome, owner)).toMatchObject({ status: 'confirmed' })
  expect((await store.books.books()).entries).toEqual(before.entries)
  expect(await store.today()).toMatchObject({ count: 0 })
  team.advance((claimSeconds + 5) / 86400)
  await checkPaid(team, input.id, before.entries.length)
}, 75_000)

async function checkPaid(team: Awaited<ReturnType<typeof enabled>>, id: string, original: number) {
  const { store, sandbox } = team
  const [sale, again] = await Promise.all([sandbox.finish(id, cashier), sandbox.finish(id, cashier)])
  expect(sale).toEqual(again)
  expect(sale).toMatchObject({ fiscal: { number: 'TI/2026/000001' }, tender: { upi: 12000 }, total: 12000 })
  expect(await store.today()).toMatchObject({ total: 12000, count: 1 })
  expect((await store.closing.view(false)).preview).toMatchObject({ cash: 0, orders: 1, tenders: { upi: 12000 } })
  expect((await store.books.books()).entries).toHaveLength(original + 1)
  expect((await store.inventory.read()).balances.find(row => row.name === 'Coffee beans')?.used).toBe(18)
}

test('PAY-06B · failed, cancelled and expired sandbox attempts leave the bill unpaid', async () => {
  const team = await enabled()
  const { sandbox, store } = team
  const input = await manage(team)
  await sandbox.begin(input, cashier)
  await sandbox.simulate({ id: input.id, outcome: 'failed' }, owner)
  await expect(sandbox.finish(input.id, cashier)).rejects.toThrow('confirmed')
  const cancel = { ...input, id: randomUUID() }
  await sandbox.begin(cancel, cashier)
  expect(await sandbox.cancel(cancel.id, cashier)).toMatchObject({ status: 'cancelled' })
  expect(await sandbox.cancel(cancel.id, cashier)).toMatchObject({ status: 'cancelled' })
  await expect(sandbox.simulate({ id: cancel.id, outcome: 'confirmed' }, owner)).rejects.toThrow('cancelled')
  const expired = { ...input, id: randomUUID() }
  await sandbox.begin(expired, cashier)
  team.advance((claimSeconds + 5) / 86400)
  expect(await sandbox.status(expired.id, cashier)).toMatchObject({ status: 'expired' })
  await expect(sandbox.simulate({ id: expired.id, outcome: 'confirmed' }, owner)).rejects.toThrow('expired')
  expect(await store.today()).toMatchObject({ count: 0, total: 0 })
}, 60_000)

test('PAY-06C · a changed original bill blocks a verified payment and prevents a second tender', async () => {
  const team = await enabled()
  const { sandbox, store } = team
  const input = await manage(team)
  await sandbox.begin(input, cashier)
  await sandbox.simulate({ id: input.id, outcome: 'confirmed' }, owner)
  team.advance((claimSeconds + 5) / 86400)
  const { operationId, cartCommand, service, menuRevision } = input.order
  const command = randomUUID()
  const items = [{ productId: 'coffee', quantity: 2 }]
  await store.stock.reserve({ orderId: operationId, command, previous: cartCommand, items, service }, cashier.username)
  await expect(sandbox.finish(input.id, cashier)).rejects.toMatchObject({ statusCode: 409 })
  const next = { operationId, items, service, menuRevision, cartCommand: command, claimId: randomUUID() }
  Object.assign(next, await reviewed(store, next, cashier.username))
  await store.carts.claim(next, cashier.username)
  await expect(store.checkout(next, cashier.username)).rejects.toThrow('already has')
  expect(await store.today()).toMatchObject({ count: 0 })
}, 60_000)

test('OB-02C-07 a changed recipe blocks a new QR and preserves a confirmed attempt for reconciliation', async () => {
  const team = await enabled()
  const { store, sandbox } = team
  const confirmed = await manage(team)
  const unstarted = await manage(team)
  await sandbox.begin(confirmed, cashier)
  await sandbox.simulate({ id: confirmed.id, outcome: 'confirmed' }, owner)
  const { revision: menuRevision } = await store.menu.read()
  const recipe = (await store.recipes.list()).find(r => r.productId === 'coffee')!
  await store.recipes.save({ operationId: randomUUID(), productId: 'coffee', menuRevision, revision: recipe.revision,
    change: { action: 'yield', units: 2 } })
  await expect(sandbox.begin(unstarted, cashier)).rejects.toThrow(/Owner review/)
  await expect(sandbox.finish(confirmed.id, cashier)).rejects.toThrow(/Owner review/)
  expect(await sandbox.status(confirmed.id, cashier)).toMatchObject({ status: 'confirmed' })
  expect(await store.today()).toMatchObject({ count: 0 })
  expect((await store.inventory.read()).movements.filter(row => row.sale)).toHaveLength(0)
}, 90000)
