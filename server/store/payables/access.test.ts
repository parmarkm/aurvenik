import { randomUUID } from 'node:crypto'
import { expect, onTestFinished, test } from 'vitest'
import { suggestedCodes } from '../../../shared/payableJournal'
import { date, payableClock, payableOwner, setupPayables, supplier } from '../../../tests/payableFixture'
import { withSessionCheck } from '../../operator'
import { openStore } from '../index'

const forbidden = { statusCode: 403 }
const conflict = { statusCode: 409 }

async function practice() {
  const store = await openStore(undefined, payableClock)
  onTestFinished(() => store.close())
  return { store, ...await setupPayables(store, false) }
}

test('AP-01,11 · one confirmed mapping, no acceptance of unauthorized, changed or stale proposals', async () => {
  const { store, read, proposal } = await practice()
  const { payables } = store
  const invalid = await proposal({ action: 'setup', mapping: suggestedCodes, reason: 'Study', date })
  await store.directory.setup({ operationId: randomUUID(), password: randomUUID(), username: payableOwner.username })
  await expect(payables.save(invalid, payableOwner)).rejects.toMatchObject(conflict)
  const valid = await proposal(invalid.change)
  for (const user of [
    { username: 'Other', role: 'admin' as const }, { ...payableOwner, role: 'executive-chef' as const },
  ]) {
    await expect(payables.read(user)).rejects.toMatchObject(forbidden)
    await expect(payables.save(valid, user)).rejects.toMatchObject(forbidden)
  }
  const submit = () => payables.save(valid, payableOwner)
  const [saved, retry] = await Promise.all([submit(), submit()])
  expect(saved).toEqual(retry)
  expect((await read()).books.entries.filter(row => row.change.kind === 'account')).toHaveLength(11)
  await expect(payables.save({ ...valid, operationId: randomUUID() }, payableOwner)).rejects.toMatchObject(conflict)
  const change = { ...valid.change, reason: 'Changed' }
  await expect(payables.save({ ...valid, change }, payableOwner)).rejects.toMatchObject(conflict)
  expect((await read()).entries).toEqual([saved])
})

test('AP-11 · revoking the signed-in session before commit rolls the entire chart back', async () => {
  const { store, read, proposal } = await practice()
  const input = await proposal({ action: 'setup', mapping: suggestedCodes, reason: 'Test', date })
  const before = await read()
  let attempts = 0
  const pending = new Promise((resolve, reject) => {
    withSessionCheck(() => ++attempts === 1, () => { store.payables.save(input, payableOwner).then(resolve, reject) })
  })
  await expect(pending).rejects.toMatchObject(forbidden)
  expect(attempts).toBe(2)
  expect(await read()).toEqual(before)
  expect((await store.activity.read({ search: input.operationId })).events).toEqual([])
})

test('AP-03,05,11 · lock, account switch and concurrent invoice reviews preserve one recorded journal', async () => {
  const { store, read, proposal, post, save, company, billId } = await practice()
  await save({ action: 'setup', mapping: suggestedCodes, reason: 'Test', date })
  const input = await proposal(post)
  const other = { username: 'Other', role: 'admin' as const }
  await expect(store.payables.save(input, other)).rejects.toMatchObject(conflict)
  const submit = () => store.payables.save(input, payableOwner)
  const [saved, again] = await Promise.all([submit(), submit()])
  expect(again).toEqual(saved)
  await expect(store.payables.save(input, other)).rejects.toMatchObject(conflict)
  await expect(save(post)).rejects.toThrow()
  const book = await read()
  const entries = book.books.entries.filter(row => row.id === input.operationId)
  expect(entries).toMatchObject([{ change: { kind: 'journal', source: 'payables' } }])
  const payment = { action: 'payment', billId, date, reference: 'Check', amount: 1, reason: 'Paid' } as const
  await expect(store.materialSettlements.save({ ...payment, operationId: randomUUID() }, payableOwner.username))
    .rejects.toMatchObject(conflict)
  const stale = await proposal(payment)
  await closePeriod(store, company.id, book.books.revision, entries[0].revision)
  await expect(store.payables.save(stale, payableOwner)).rejects.toMatchObject(conflict)
  await expect(save(payment)).rejects.toThrow(/locked/)
  expect(await submit()).toEqual(saved)
  expect((await read()).settlements).toHaveLength(0)
  await redacted(store, input.operationId)
})

type Store = Awaited<ReturnType<typeof openStore>>

async function closePeriod(store: Store, companyId: string, revision: number, original: number) {
  const base = { revision, companyId, id: randomUUID() }
  const reverse = { kind: 'reverse', original, date, reason: 'Direct reversal' } as const
  await expect(store.books.saveBook({ ...base, change: reverse }, payableOwner.username)).rejects.toMatchObject({ statusCode: 400 })
  const change = { kind: 'lock', start: '2026-04-01', reason: 'Closed' } as const
  await store.books.saveBook({ ...base, change }, payableOwner.username)
}

async function redacted(store: Store, search: string) {
  const { events } = await store.activity.read({ search })
  expect(events).toMatchObject([{ action: 'Supplier accounting', actor: payableOwner.username }])
  for (const value of [supplier, 'PAY-001', 'Filed']) expect(JSON.stringify(events)).not.toContain(value)
  expect(events[0].details).not.toMatch(/118000|₹/)
}

async function prepareBags({ store, save, post }: Awaited<ReturnType<typeof practice>>) {
  await save({ action: 'setup', mapping: suggestedCodes, date, reason: 'Study' })
  const billId = randomUUID()
  const { lines } = await store.materialBills.receive({
    operationId: billId, supplier, invoiceNumber: 'Old bags', invoiceDate: date,
    lines: [{ code: 'PKG-0001', quantity: 5, amount: 1500, tax: 0 }],
  }, payableOwner.username)
  await save({ ...post, billId, checkId: undefined })
  return { billId, ...lines[0] }
}

test('AP-07 · an inventory hold invalidates a prepared return even with no supply or invoice edits', async () => {
  const setup = await practice()
  const { store, save, read, proposal } = setup
  const { billId, receiptId, name, kind } = await prepareBags(setup)
  const stale = await proposal({
    action: 'return', billId, receiptId, date, destination: 'inventory', reference: 'RT', reason: 'Damaged', quantity: 5,
  })
  const before = await read()
  expect(before.returnable[receiptId]).toBe(5)
  const { revision } = await store.inventory.read()
  await store.inventory.save({
    operationId: randomUUID(), action: 'dispose', name, kind, receiptId, revision, reason: 'Torn bag', quantity: 1,
  }, payableOwner.username)
  const { token, returnable, ...after } = await read()
  expect(returnable[receiptId]).toBe(4)
  expect(token).not.toBe(before.token)
  expect({ ...after, token: before.token, returnable: before.returnable }).toEqual(before)
  await expect(store.payables.save(stale, payableOwner)).rejects.toMatchObject(conflict)
  await expect(save(stale.change)).rejects.toThrow(/unheld stock/)
  expect((await read()).settlements).toEqual([])
})
