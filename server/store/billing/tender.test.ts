import { payReviewed, reviewed } from '../../../tests/cleared-sale'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, onTestFinished, test } from 'vitest'
import type { Checkout } from '../../../shared/contracts'
import { billingClock, walkIn } from '../../../tests/billingFixture'
import { cashier, order, practice } from '../../../tests/posSetup'
import { openStore } from '../index'
import { withSessionCheck } from '../../operator'

type Sample = Awaited<ReturnType<typeof practice>>
const mapping = { upi: 'AR.UPI', card: 'AR.CARD' }

async function approveAccounts(sample: Sample) {
  const { policy } = await sample.read()
  if (!policy) throw new Error('Setup required')
  const entry = await sample.save({
    kind: 'setup', policy: { mapping: { ...policy.mapping, ...mapping }, terms: policy.terms },
  })
  expect(entry.revision).toBe(2)
  return policy
}

function split(): Checkout {
  const input = order('coffee', 'bread')
  return { ...input, items: [{ productId: 'coffee', quantity: 2 }, input.items[1]], tender: { cash: 10000, upi: 20000 } }
}

test('PAY-02A/B/D · reject incomplete amounts or missing clearing links before posting', async () => {
  const sample = await practice()
  const { store, approve, read, pos } = sample
  await approve()
  const payment = await reviewed(store, { ...order('coffee'), tender: { upi: 12000 } }, cashier.username)
  await expect(pos.check(payment, cashier.username)).rejects.toThrow('Set up the UPI clearing account')
  await expect(store.checkout(payment, cashier.username)).rejects.toThrow('Set up the UPI clearing account')
  await expect(store.checkout({ ...payment, tender: { upi: 11999 } }, cashier.username)).rejects.toThrow('must match')
  expect(await store.today()).toMatchObject({ count: 0, total: 0 })
  expect((await read()).rows).toHaveLength(1)
  const previous = await approveAccounts(sample)
  await expect(sample.save({ kind: 'setup', policy: { ...previous, mapping: { ...previous.mapping, ...mapping, upi: 'OTHER' } } }))
    .rejects.toThrow('Keep the approved chart mapping')
  await pos.check(payment, cashier.username)
  expect(await store.today()).toMatchObject({ count: 0, total: 0 })
}, 60_000)

async function paidSplit(path: string) {
  const sample = await practice(path)
  try {
    await approveAccounts(sample)
    await sample.approve()
    const input = split()
    await sample.store.stock.reserve({ orderId: input.operationId, command: input.operationId, items: input.items }, cashier.username)
    Object.assign(input, await reviewed(sample.store, input, cashier.username))
    const { checkout } = sample.store
    const [sale, retry] = await Promise.all([checkout(input, cashier.username), checkout(input, cashier.username)])
    expect(sale).toEqual(retry)
    expect(sale).toMatchObject({ total: 30000, tender: { cash: 10000, upi: 20000, card: 0 }, fiscal: { kind: 'invoice' } })
    await expect(checkout({ ...input, tender: { cash: 20000, upi: 10000 } }, cashier.username)).rejects.toMatchObject({ statusCode: 409 })
    return { input, sale, owner: sample.owner }
  } finally { await sample.store.close() }
}

test('PAY-02B/C/D · paid split replays after restart, with one fiscal document and one drawer allocation', async () => {
  const path = await mkdtemp(join(tmpdir(), 'pay02-'))
  onTestFinished(() => rm(path, { recursive: true, force: true }))
  const { input, sale, owner } = await paidSplit(path)
  const store = await openStore(path, billingClock, true)
  try {
    expect(await store.checkout(input, cashier.username)).toEqual(sale)
    const { rows, unbilled } = await store.billing.read(owner)
    expect(unbilled).toEqual([])
    const row = rows.find(row => row.receipt === sale.number)!
    expect((await store.billing.document(row.id, owner)).tender).toEqual(sale.tender)
    const journal = (await store.books.books()).entries.find(entry => entry.revision === row.journal)!
    expect(journal.change).toMatchObject({ lines: [
      { code: 'AR.CASH', side: 'debit', paise: 10000 },
      { code: 'AR.UPI', side: 'debit', paise: 20000 },
      { code: 'AR.SALES', side: 'credit', paise: 28571 },
      { code: 'OUT.CGST', side: 'credit', paise: 715 },
      { code: 'OUT.SGST', side: 'credit', paise: 714 },
    ] })
    expect(await store.today()).toMatchObject({ count: 1, total: 30000 })
    expect((await store.closing.view(false)).preview).toMatchObject({ cash: 10000, tenders: sale.tender })
    expect((await store.inventory.read()).balances.find(row => row.name === 'Coffee beans')?.used).toBe(36)
    expect((await store.stock.read()).bread.outlet).toBe(11)
  } finally { await store.close() }
}, 90_000)

test('PAY-02C/D · a card receipt can be billed later with its original method and no second payment', async () => {
  const sample = await practice()
  const { store, cafe, save, read } = sample
  const sale = await payReviewed(store, { ...order('coffee'), tender: { card: 12000 } }, cashier.username)
  expect(sale.fiscal).toBeUndefined()
  expect((await read()).unbilled[0]?.number).toBe(sale.number)
  const issue = { kind: 'issue', order: { ...walkIn(cafe.id), channel: 'takeaway', receipt: sale.number } } as const
  await expect(save(issue)).rejects.toThrow('Set up the card clearing account')
  await approveAccounts(sample)
  const entry = await save(issue)
  expect(entry.document?.tender).toEqual(sale.tender)
  const journal = (await store.books.books()).entries.find(row => row.revision === entry.journal)!
  expect(journal.change).toMatchObject({ lines: expect.arrayContaining([{ code: 'AR.CARD', side: 'debit', paise: 12000 }]) })
  const note = await save({ kind: 'credit', original: entry.id, line: 1, amount: 1000, reason: 'Practice adjustment' })
  expect(note.document?.tender).toBeUndefined()
  expect(await store.today()).toMatchObject({ count: 1, total: 12000 })
  expect((await store.closing.view(false)).preview).toMatchObject({ cash: 0, tenders: { upi: 0, card: 12000 } })
}, 60_000)

test('PAY-02B · a revoked session cannot commit a manual-mode digital receipt', async () => {
  const { store } = await practice()
  const input = await reviewed(store, { ...order('coffee'), tender: { card: 12000 } }, cashier.username)
  const payment = new Promise((resolve, reject) => {
    withSessionCheck(() => false, () => { store.checkout(input, cashier.username).then(resolve, reject) })
  })
  await expect(payment).rejects.toMatchObject({ statusCode: 403 })
  expect(await store.today()).toMatchObject({ count: 0, total: 0 })
  expect((await store.inventory.read()).balances.find(row => row.name === 'Coffee beans')?.used).toBe(0)
  expect((await store.checkout(input, cashier.username)).tender).toMatchObject({ card: 12000 })
}, 60_000)
