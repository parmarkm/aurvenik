import { payReviewed, stockLatte } from '../../../tests/cleared-sale'
import { randomUUID } from 'node:crypto'
import { expect, onTestFinished, test } from 'vitest'
import { suggestedCodes } from '../../../shared/billingJournal'
import { trialBalance } from '../../../shared/books/trial'
import { billingClock, setupBilling, walkIn, wholesale } from '../../../tests/billingFixture'
import { openStore } from '../index'

async function practice() {
  const store = await openStore(undefined, billingClock, true)
  onTestFinished(() => store.close())
  return { store, ...await setupBilling(store) }
}

type Practice = Awaited<ReturnType<typeof practice>>

async function balances({ store, start }: Practice) {
  const trial = trialBalance(await store.books.books(), start)!
  expect(trial.balanced).toBe(true)
  return Object.fromEntries(Object.entries(suggestedCodes).map(([key, code]) =>
    [key, Number(trial.rows.find(row => row.code === code)!.end)]))
}

test('SAL-03/04/05 · one local cash journal, one recipe, exact reprint and a distinct bill of supply', async () => {
  const exercise = await practice()
  const { store, cafe, proposal, owner, save } = exercise
  const input = await proposal({ kind: 'issue', order: walkIn(cafe.id) })
  const submit = () => store.billing.save(input, owner)
  const [entry, retry] = await Promise.all([submit(), submit()])
  expect(retry).toEqual(entry)
  expect(entry.document).toMatchObject({
    number: 'TI/2026/000001', totals: { payable: 12000, base: 11429, tax: { cgst: 286, sgst: 285 } },
  })
  expect(await balances(exercise)).toMatchObject({ cash: 12000, revenue: -11429, cgst: -286, sgst: -285 })
  await store.settings.write('receipt', { footer: 'New footer', showContact: false })
  expect(await store.billing.document(entry.id, owner)).toEqual(entry.document)
  expect(await submit()).toEqual(entry)
  expect(await store.today()).toMatchObject({ count: 1, total: 12000 })
  const { balances: stock } = await store.inventory.read()
  expect(stock.find(item => item.name === 'Coffee beans')).toMatchObject({ used: 18, onHand: 162 })
  await stockLatte(store)
  const second = await save({ kind: 'issue', order: walkIn(cafe.id, 'latte') })
  expect(second.document).toMatchObject({ number: 'BS/2026/000001', totals: { payable: 15000, base: 15000 } })
})

test('SAL-02/06/09 · interstate debt changes by the original tax and notes without changing the drawer or batches', async () => {
  const exercise = await practice()
  const { store, cafe, save, read } = exercise
  const entry = await save({ kind: 'issue', order: wholesale(cafe.id) })
  expect(entry.document).toMatchObject({
    due: '2027-01-04', totals: { payable: 12600, base: 12000, tax: { igst: 600 } },
  })
  expect(entry.batches).toMatchObject([{ productId: 'bread', quantity: 2 }])
  expect(await balances(exercise)).toMatchObject({ cash: 0, revenue: -12000, igst: -600, receivable: 12600 })
  const note = { original: entry.id, amount: 2000, line: 1, reason: 'Revised price' }
  const credit = await save({ ...note, kind: 'credit' })
  expect(credit.document).toMatchObject({ original: entry.document!.number, totals: { payable: 2100 } })
  await save({ ...note, kind: 'debit', amount: 1000 })
  await expect(save({ ...note, kind: 'credit', amount: 12001 })).rejects.toThrow()
  expect(await store.today()).toMatchObject({ count: 0, total: 0 })
  expect((await store.stock.read()).bread.outlet).toBe(10)
  expect(await balances(exercise)).toMatchObject({ cash: 0, receivable: 11550, revenue: -11000, igst: -550 })
  const { rows } = await read()
  expect(rows.find(row => row.id === entry.id)).toMatchObject({ outstanding: 11550 })
  expect(JSON.stringify(rows)).not.toMatch(/Example Buyer|Market Lane|ABCDE|Revised price/)
})

test('SAL-04/09 · link a cash receipt once without consuming twice. A credit creates a liability only', async () => {
  const exercise = await practice()
  const { store, cafe, save, read } = exercise
  const sale = await payReviewed(store, {
    operationId: randomUUID(), service: 'Dine in', items: [{ productId: 'coffee', quantity: 1 }],
  })
  expect((await read(sale.number)).receipt).toEqual(sale)
  const before = await store.inventory.read()
  const order = { ...walkIn(cafe.id), receipt: sale.number }
  const { id } = await save({ kind: 'issue', order })
  await expect(save({ kind: 'issue', order })).rejects.toMatchObject({ statusCode: 409 })
  await expect(read(sale.number)).rejects.toMatchObject({ statusCode: 409 })
  await save({ kind: 'credit', original: id, line: 1, amount: 11429, reason: 'Price correction' })
  expect(await balances(exercise)).toMatchObject({ cash: 12000, refunds: -12000, revenue: 0, cgst: 0, sgst: 0 })
  expect(await store.today()).toMatchObject({ count: 1, total: 12000 })
  expect(await store.inventory.read()).toEqual(before)
})
