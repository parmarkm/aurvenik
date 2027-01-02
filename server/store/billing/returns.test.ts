import { randomUUID } from 'node:crypto'
import { expect, test } from 'vitest'
import { trialBalance } from '../../../shared/books/trial'
import type { ReturnRequest } from '../../../shared/returns'
import { walkIn, wholesale } from '../../../tests/billingFixture'
import { payReviewed, stockLatte } from '../../../tests/cleared-sale'
import { cashier, order, practice } from '../../../tests/posSetup'

type Sample = Awaited<ReturnType<typeof practice>>

async function confirm({ store: { saleReturns }, owner }: Sample, request: ReturnRequest) {
  const { proof } = await saleReturns.review(request, owner)
  return saleReturns.confirm({ request, id: randomUUID(), confirmed: true, proof }, owner)
}

function approve(sample: Sample, receipt: number) {
  return confirm(sample, { action: 'approve', receipt, reason: 'wrong-order', disposition: 'not-returned' })
}

test('OB-03G · direct issued sale with split gross prices reverses once and clears the refund payable', async () => {
  const sample = await practice()
  const { store, read, save, cafe, start } = sample
  const order = walkIn(cafe.id)
  order.lines[0] = { ...order.lines[0], quantity: 2, discount: 1 }
  const { receipt, document } = await save({ kind: 'issue', order })
  const sale = await store.today()
  expect(sale.sales[0].lines).toHaveLength(2)
  const initialStock = await store.inventory.read()
  const approved = await approve(sample, receipt!)
  expect(approved).toMatchObject({
    invoice: document!.number, lines: [{ name: 'Cappuccino', quantity: 2 }], total: 23999, credits: ['CN/2026/000001'],
  })
  expect((await read()).rows.at(-1)).toMatchObject({ amount: 23999, refund: 23999 })
  await confirm(sample, { action: 'record', receipt: receipt! })
  expect((await read()).rows.at(-1)).toMatchObject({ amount: 23999, refund: 0 })
  const trial = trialBalance(await store.books.books(), start)!
  expect(trial.balanced).toBe(true)
  expect(trial.rows.every(row => row.end === 0n)).toBe(true)
  expect(await store.today()).toEqual(sale)
  expect(await store.inventory.read()).toEqual(initialStock)
}, 60_000)

test('OB-03G · manual conversion and several notes on a line reuse the full original card liability', async () => {
  const sample = await practice()
  const { store, read, save, cafe, owner } = sample
  const { policy } = await read()
  await save({ kind: 'setup', policy: { ...policy!, mapping: { ...policy!.mapping, card: 'AR.CARD' } } })
  const sale = await payReviewed(store, { ...order('coffee'), tender: { card: 12000 } }, cashier.username)
  const receipt = sale.number
  await expect(store.saleReturns.lookup(receipt, owner)).rejects.toThrow(/Bill a receipt/)
  const { id } = await save({ kind: 'issue', order: { ...walkIn(cafe.id), channel: 'takeaway', receipt } })
  for (const amount of [1001, 10428]) {
    await save({ kind: 'credit', original: id, line: 1, amount, reason: 'Practice correction' })
  }
  const books = await store.books.books()
  expect(await approve(sample, receipt)).toMatchObject({
    credits: ['CN/2026/000001', 'CN/2026/000002'], tender: { cash: 0, card: 12000, upi: 0 }, base: 11429, tax: 571,
  })
  expect(await store.books.books()).toEqual(books)
  await confirm(sample, { action: 'record', receipt, reference: 'TEST-1' })
  expect((await read()).rows.filter(row => row.kind === 'credit').map(row => row.refund)).toEqual([0, 0])
  expect((await store.books.books()).entries.at(-1)?.change).toMatchObject({ lines: [
    { code: 'AR.REFUND', side: 'debit', paise: 12000 }, { code: 'AR.CARD', side: 'credit', paise: 12000 },
  ] })
}, 60_000)

test('OB-03G · exempt direct supply can be credited, wholesale, credit and partner orders cannot', async () => {
  const sample = await practice()
  const { store, cafe, save, owner } = sample
  await stockLatte(store)
  const exempt = await save({ kind: 'issue', order: walkIn(cafe.id, 'latte') })
  expect(await approve(sample, exempt.receipt!)).toMatchObject({ invoice: 'BS/2026/000001', total: 15000, tax: 0 })
  const buyer = wholesale(cafe.id).buyer
  const orders = [
    { ...wholesale(cafe.id), settlement: 'cash' } as const,
    { ...walkIn(cafe.id), settlement: 'credit', buyer, consent: 'DPDP-1' } as const,
    { ...walkIn(cafe.id), channel: 'zomato' } as const,
    { ...walkIn(cafe.id), channel: 'swiggy' } as const,
  ]
  for (const order of orders) {
    const entry = await save({ kind: 'issue', order })
    await expect(store.saleReturns.lookup(entry.receipt!, owner)).rejects.toThrow(/paid retail sale/)
  }
}, 60_000)
