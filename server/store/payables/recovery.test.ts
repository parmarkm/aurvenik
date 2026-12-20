import { randomUUID } from 'node:crypto'
import { cp, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { expect, onTestFinished, test } from 'vitest'
import { trialBalance } from '../../../shared/books/trial'
import { payableRows, type PayableInput } from '../../../shared/payables'
import { date, payableClock, payableOwner, setupPayables } from '../../../tests/payableFixture'
import { openStore } from '../index'

async function prepare(path: string) {
  const store = await openStore(path, payableClock)
  try {
    const { read, save, proposal, post, billId, receiptId } = await setupPayables(store)
    await save(post)
    const line = { date, billId, receiptId, destination: 'inventory' as const, reason: 'Reviewed', evidence: '2B match' }
    await save({
      ...line, action: 'reviewITC', eligible: 10800, use: 'shared', statement: 'matched',
      ims: 'accepted', reviewer: 'Reviewer', due: '2027-01-20',
    })
    await save({ ...line, action: 'claimITC', amount: 10800 })
    await save({ date, action: 'payment', amount: 118000, reference: 'Paid', billId, reason: 'Paid in full' })
    const input = await proposal({
      action: 'return', billId, receiptId, date, reference: 'RET-01', reason: 'Quality', destination: 'inventory', quantity: 2500,
    })
    const lots = (await store.supply.read(payableOwner)).lots
    return { input, before: await read(), lots }
  } finally { await store.close() }
}

async function setFailure(path: string, enabled: boolean) {
  const client = new PGlite(path)
  try {
    if (enabled) {
      await client.exec("ALTER TABLE operator_activity ADD CONSTRAINT ap_interrupt CHECK (action <> 'Supplier accounting') NOT VALID")
    } else await client.exec('ALTER TABLE operator_activity DROP CONSTRAINT ap_interrupt')
  } finally { await client.close() }
}

async function interrupt(path: string, { input, before, lots }: Awaited<ReturnType<typeof prepare>>) {
  await setFailure(path, true)
  const store = await openStore(path, payableClock)
  try {
    await expect(store.payables.save(input, payableOwner)).rejects.toThrow()
    expect(await store.payables.read(payableOwner)).toEqual(before)
    expect((await store.supply.read(payableOwner)).lots).toEqual(lots)
    expect((await store.activity.read({ search: input.operationId })).events).toHaveLength(0)
  } finally { await store.close() }
  await setFailure(path, false)
}

async function approve(path: string, input: PayableInput) {
  const store = await openStore(path, payableClock)
  try {
    const save = () => store.payables.save(input, payableOwner)
    const [one, retry] = await Promise.all([save(), save()])
    expect(retry).toEqual(one)
    const book = await store.payables.read(payableOwner)
    expect(book.settlements).toMatchObject([{ action: 'return', amount: 29500 }, { action: 'payment', amount: 118000 }])
    expect(payableRows(book)).toMatchObject([{
      due: 0, credit: 29500, cost: 80400, taxes: [{ credit: { tax: 13500, claimed: 8100, blocked: 5400 } }],
    }])
    expect(trialBalance(book.books, '2026-04-01')).toMatchObject({ balanced: true })
    expect((await store.supply.read(payableOwner)).lots).toMatchObject([{ available: 7500000 }])
    const { events } = await store.activity.read({ search: input.operationId })
    expect(events).toMatchObject([{ action: 'Supplier accounting', actor: payableOwner.username }])
    expect(JSON.stringify(events)).not.toMatch(/RET-01|Quality|PAY-001/)
    expect(events[0].details).not.toMatch(/29500|₹/)
    return { one, book }
  } finally { await store.close() }
}

test('AP-07,11 · a failed activity rolls back stock, journal, settlement and credit. Restore preserves one return', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'payables-restore-'))
  const path = join(dir, 'source'), copy = join(dir, 'restored')
  onTestFinished(() => rm(dir, { recursive: true, force: true, maxRetries: 3 }))
  const source = await prepare(path)
  await interrupt(path, source)
  const { one, book } = await approve(path, source.input)
  await cp(path, copy, { recursive: true })
  const store = await openStore(copy, payableClock)
  try {
    expect(await store.payables.save(source.input, payableOwner)).toEqual(one)
    expect(await store.payables.read(payableOwner)).toEqual(book)
    const duplicate = { ...source.input, operationId: randomUUID(), token: book.token, revision: book.revision }
    await expect(store.payables.save(duplicate, payableOwner)).rejects.toThrow()
    expect((await store.supply.read(payableOwner)).lots).toMatchObject([{ available: 7500000 }])
    expect(await store.payables.read(payableOwner)).toEqual(book)
  } finally { await store.close() }
}, 90000)
