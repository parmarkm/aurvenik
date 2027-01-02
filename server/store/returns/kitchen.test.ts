import { randomUUID } from 'node:crypto'
import { expect, test } from 'vitest'
import { approval, conflict } from '../../../tests/kitchen-progress-fixture'
import { cashier, order, practice } from '../../../tests/posSetup'
import { approvalForSale, reviewedReturn, splitSale, type ReturnTeam } from '../../../tests/saleReturnFixture'

async function kitchenSale(team: ReturnTeam) {
  const { store, owner, pay } = team
  const input = order('coffee')
  await store.holds.hold({ ...input, label: 'Table One', menuRevision: 0 }, cashier.username)
  const { number: receipt } = await pay(input)
  const kitchen = store.holds.kitchen
  const read = () => kitchen.ticket(1, owner)
  for (const action of ['start', 'ready'] as const) await kitchen.confirm(approval(await read(), action), owner)
  const handoff = approval(await read(), 'handoff')
  return { receipt, read, kitchen, handoff, release: () => kitchen.confirm(handoff, owner) }
}

async function balances({ store }: ReturnTeam) {
  return {
    gross: await store.today(), stock: await store.stock.read(), batches: await store.batches.read(),
    inventory: await store.inventory.read(), closing: (await store.closing.view(false)).preview,
  }
}

test('OB-03G G1 · one approval reverses both lines, preserves gross, batches and consumed ingredients', async () => {
  const team = await splitSale()
  const { owner, store, receipt, sale } = team
  const desk = store.saleReturns
  const before = await balances(team)
  const books = await store.books.books()
  const register = await team.read()
  const draft = await reviewedReturn(desk, approvalForSale(receipt))
  expect(await store.books.books()).toEqual(books)
  expect(await team.read()).toEqual(register)
  expect(await desk.pending(cashier)).toEqual([])
  const [result, repeat] = await Promise.all([desk.confirm(draft, owner), desk.confirm(draft, owner)])
  expect(repeat).toEqual(result)
  expect(result).toMatchObject({
    receipt, total: 18000, base: sale.fiscal!.base, tax: 18000 - sale.fiscal!.base,
    batches: sale.batches!.map(({ batch, quantity }) => ({ batch, quantity })),
    approval: { reason: 'quality', disposition: 'quarantined' },
  })
  const credits = (await team.read()).rows.filter(row => row.kind === 'credit')
  expect(credits.map(row => row.number)).toEqual(result.credits)
  expect(credits.map(row => row.refund)).toEqual([12000, 6000])
  await expect(desk.confirm({ ...draft, id: randomUUID() }, owner)).rejects.toMatchObject(conflict)
  expect(await balances(team)).toEqual(before)
}, 60_000)

test('OB-03G G1 · the approved return stops an outstanding KOT including a reviewed handoff', async () => {
  const team = await practice()
  await team.approve()
  const { owner, store } = team
  const { receipt, read, release, kitchen } = await kitchenSale(team)
  const draft = await reviewedReturn(store.saleReturns, approvalForSale(receipt))
  await store.saleReturns.confirm(draft, owner)
  expect(await kitchen.queue(owner)).toEqual([])
  await expect(read()).rejects.toMatchObject(conflict)
  await expect(release()).rejects.toMatchObject(conflict)
  expect((await store.activity.read({ search: 'Kitchen handoff' })).events).toHaveLength(0)
}, 60_000)

test('OB-03G G1 · a handoff invalidates an earlier return review and remains visible after credit', async () => {
  const team = await practice()
  await team.approve()
  const { owner, store } = team
  const { receipt, read, release } = await kitchenSale(team)
  const desk = store.saleReturns
  const request = approvalForSale(receipt)
  const stale = await reviewedReturn(desk, request)
  const handed = await release()
  await expect(desk.confirm(stale, owner)).rejects.toMatchObject(conflict)
  const current = await reviewedReturn(desk, request)
  await desk.confirm(current, owner)
  expect(await read()).toMatchObject({ stage: 'handed-over', paid: true, updatedAt: handed.at })
  expect(await release()).toEqual(handed)
}, 60_000)

test('OB-03G G1/G3 · even a partial Books credit stops a KOT. Reuse a complete set without new notes', async () => {
  const team = await practice()
  await team.approve()
  const { owner, store, save } = team
  const { receipt, release } = await kitchenSale(team)
  const desk = store.saleReturns
  const original = (await team.read()).rows.find(row => row.receipt === receipt)!.id
  const issue = (amount: number) => save({ kind: 'credit', original, amount, line: 1, reason: 'Practice credit' })
  const partial = await issue(1000)
  await expect(release()).rejects.toMatchObject(conflict)
  await expect(desk.review(approvalForSale(receipt), owner)).rejects.toMatchObject(conflict)
  const remaining = await issue(10429)
  const register = await team.read()
  const books = await store.books.books()
  const result = await desk.confirm(await reviewedReturn(desk, approvalForSale(receipt)), owner)
  expect(result.credits).toEqual([partial.document!.number, remaining.document!.number])
  expect(await team.read()).toEqual(register)
  expect(await store.books.books()).toEqual(books)
  const payout = await reviewedReturn(desk, { action: 'record', receipt }, cashier)
  await desk.confirm(payout, cashier)
  expect((await team.read()).rows.filter(row => row.refund)).toEqual([])
}, 60_000)
