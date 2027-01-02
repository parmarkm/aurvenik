import { cp, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { expect, onTestFinished, test } from 'vitest'
import type { ReturnConfirmation } from '../../../shared/returns'
import { billingClock, billingOwner as owner } from '../../../tests/billingFixture'
import { cashier } from '../../../tests/posSetup'
import { approvalForSale, mixed, reviewedReturn, splitSale } from '../../../tests/saleReturnFixture'
import { activityStore, installActivity } from '../activity'
import { billingStore } from '../billing'
import { booksStore } from '../books'
import { openStore } from '../index'
import { saleReturnStore } from './index'

async function prepare(path: string) {
  const { store, receipt } = await splitSale(path)
  try {
    return await reviewedReturn(store.saleReturns, approvalForSale(receipt))
  } finally { await store.close() }
}

async function interrupt(client: PGlite, command: ReturnConfirmation) {
  const db = drizzle(client)
  await installActivity(db, billingClock)
  const desk = saleReturnStore(db, billingClock)
  const books = booksStore(db, billingClock)
  const billing = billingStore(db, billingClock)
  const user = command.request.action === 'approve' ? owner : cashier
  const snapshot = async () => ({
    ledger: await books.books(), register: await billing.read(owner), pending: await desk.pending(cashier),
    sale: await desk.lookup(command.request.receipt, owner), audit: await activityStore(db).read({ search: command.id }),
  })
  const before = await snapshot()
  await client.exec(`ALTER TABLE operator_activity ADD CONSTRAINT reject_return_audit
    CHECK (action NOT IN ('Sale return approved', 'Sale refund recorded')) NOT VALID`)
  await expect(desk.confirm(command, user)).rejects.toThrow()
  await client.exec('ALTER TABLE operator_activity DROP CONSTRAINT reject_return_audit')
  expect(await snapshot()).toEqual(before)
  return desk.confirm(command, user)
}

async function exercise(path: string, command: ReturnConfirmation) {
  const client = new PGlite(path)
  try {
    const approval = await interrupt(client, command)
    const desk = saleReturnStore(drizzle(client), billingClock)
    const request = { action: 'record' as const, receipt: approval.receipt, reference: 'PRIVATE-REFERENCE' }
    const payment = await reviewedReturn(desk, request, cashier)
    const payout = await interrupt(client, payment)
    return { command, approval, payment, payout }
  } finally { await client.close() }
}

async function verify(path: string, { command, approval, payment, payout }: Awaited<ReturnType<typeof exercise>>) {
  const store = await openStore(path, billingClock, true)
  const { saleReturns: desk } = store
  try {
    expect(await desk.confirm(command, owner)).toEqual(approval)
    expect(await desk.confirm(payment, cashier)).toEqual(payout)
    expect(await desk.lookup(payout.receipt, cashier)).toEqual(payout)
    const altered = { ...payment, request: { action: 'record' as const, receipt: payout.receipt, reference: 'CHANGED' } }
    await expect(desk.confirm(altered, cashier)).rejects.toMatchObject({ statusCode: 409 })
    expect((await store.closing.view(false)).preview).toMatchObject({
      orders: 1, tenders: mixed, cash: 0, refunds: { count: 1, ...mixed },
    })
    const log = async (search: string) => (await store.activity.read({ search })).events
    const approvals = await log(command.id)
    const payments = await log(payment.id)
    expect(approvals).toMatchObject([{ action: 'Sale return approved', actor: owner.username, outlet: 'CAF' }])
    expect(payments.filter(row => row.action === 'Sale refund recorded')).toMatchObject([{ actor: cashier.username, outlet: 'CAF' }])
    expect(JSON.stringify([approvals, payments])).not.toMatch(/PRIVATE-REFERENCE|quality|quarantined/)
    expect((await store.books.books()).entries.filter(row => row.id === payment.id)).toHaveLength(1)
  } finally { await store.close() }
}

test('OB-03G G3 · audit failure rolls back each step. Recover both lost replies from a reopened copy', async () => {
  const root = await mkdtemp(join(tmpdir(), 'sale-return-'))
  onTestFinished(() => rm(root, { recursive: true, force: true }))
  const path = join(root, 'original')
  const copy = join(root, 'restored')
  const command = await prepare(path)
  const results = await exercise(path, command)
  await cp(path, copy, { recursive: true })
  await verify(copy, results)
}, 90_000)
