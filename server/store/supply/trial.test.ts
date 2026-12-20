import { randomUUID } from 'node:crypto'
import { expect, onTestFinished, test } from 'vitest'
import type { SupplyChange, TrialClose, TrialIssue } from '../../../shared/supply'
import { prepareSites } from '../../../tests/sites-fixture'
import { openStore } from '../index'

const owner = { username: 'fixture-owner', role: 'admin' } as const
const cashier = { username: 'counter', role: 'cashier' } as const

async function practice() {
  let now = new Date('2026-12-20T12:00:00Z')
  const store = await openStore(undefined, () => now)
  onTestFinished(() => store.close())
  const { company, bakery, cafe } = await prepareSites(store)
  const { supply } = store
  const draft = (revision: number, change: SupplyChange, siteId = bakery.id) => ({
    revision, change, siteId, operationId: randomUUID(),
  })
  const delivery = draft(0, {
    action: 'delivery', supplier: 'Trial mill', code: 'ING-0001', reference: 'DEL-1', lot: 'LOT1',
    accepted: 10_000, damaged: 0, date: '2026-12-20', expiry: '2026-12-20',
  })
  await supply.save(delivery, owner)
  const issue: TrialIssue = {
    action: 'issue', receiptId: delivery.operationId, trial: 'Puff 1', quantity: 1000, reason: 'First mix',
  }
  const stock = async () => (await supply.read(owner)).lots.find(lot => lot.receiptId === issue.receiptId)
  const tomorrow = () => { now = new Date('2026-12-21T10:00:00Z') }
  return { supply, issue, draft, stock, tomorrow, cafe, company, bakery, store }
}

function settle(issueId: string): TrialClose {
  return { action: 'reconcile', issueId, returned: 250, discarded: 150, safe: true, cancelled: false, reason: 'Trial complete' }
}

test('PUR-06,07 one gram issued, 250 mg restored, 150 mg discarded within 750 mg net usage', async () => {
  const { supply, draft, issue, stock } = await practice()
  const input = draft(1, issue)
  const save = () => supply.save(input, owner)
  const [issued, same] = await Promise.all([save(), save()])
  expect(same).toEqual(issued)
  expect(await stock()).toMatchObject({ available: 9000, remaining: 9000 })
  const close = draft(2, settle(issued.operationId))
  const reconcile = () => supply.save(close, owner)
  const [saved, replay] = await Promise.all([reconcile(), reconcile()])
  expect(replay).toEqual(saved)
  expect(await save()).toEqual(issued)
  expect(await stock()).toMatchObject({ available: 9250, remaining: 9250, unbilled: 10000 })
  await expect(supply.save(draft(3, close.change), owner)).rejects.toThrow(/already reconciled/)
  const book = await supply.read(owner)
  expect(book.entries).toHaveLength(3)
  expect(book.entries.slice(1)).toMatchObject([issued, saved])
})

test('PUR-06 refusal on over-issue, wrong lot or site, counter access, stale saves and changed retries', async () => {
  const { supply, draft, issue, stock, cafe } = await practice()
  const input = draft(1, issue)
  await expect(supply.save(input, cashier)).rejects.toMatchObject({ statusCode: 403 })
  await expect(supply.save(draft(1, { ...issue, receiptId: randomUUID() }), owner)).rejects.toThrow()
  await expect(supply.save(draft(0, issue, cafe.id), owner)).rejects.toThrow()
  await expect(supply.save(draft(1, { ...issue, quantity: 10001 }), owner)).rejects.toThrow()
  await supply.save(input, owner)
  await expect(supply.save({ ...input, change: { ...issue, quantity: 500 } }, owner)).rejects.toThrow()
  await expect(supply.save({ ...input, revision: 2 }, owner)).rejects.toThrow()
  await expect(supply.save(draft(1, issue), owner)).rejects.toThrow()
  expect(await stock()).toMatchObject({ available: 9000 })
})

test('PUR-07 reconcile a cancelled 0.5 g run once, refusing unsafe, excess and cross-site returns', async () => {
  const { supply, draft, issue, stock, cafe } = await practice()
  const issued = await supply.save(draft(1, { ...issue, quantity: 500 }), owner)
  expect(await stock()).toMatchObject({ available: 9500 })
  const close = { ...settle(issued.operationId), cancelled: true, reason: 'Cancelled', returned: 500, discarded: 0 }
  await expect(supply.save(draft(2, { ...close, safe: false }), owner)).rejects.toThrow()
  await expect(supply.save(draft(2, { ...close, discarded: 1 }), owner)).rejects.toThrow()
  await expect(supply.save(draft(0, close, cafe.id), owner)).rejects.toThrow()
  const input = draft(2, close)
  const saved = await supply.save(input, owner)
  expect(await supply.save(input, owner)).toEqual(saved)
  expect(await stock()).toMatchObject({ available: 10000 })
})

test('PUR-05,06 a return to an expired lot restores physical quantity only', async () => {
  const { supply, draft, issue, stock, tomorrow } = await practice()
  const issued = await supply.save(draft(1, issue), owner)
  tomorrow()
  await supply.save(draft(2, settle(issued.operationId)), owner)
  expect(await stock()).toMatchObject({ remaining: 9250, available: 0, expired: true })
  await expect(supply.save(draft(3, issue), owner)).rejects.toThrow()
})

test('PUR-05,06 pending disposal holds remain unavailable to trials until release', async () => {
  const { store, company, bakery, cafe, supply, issue, draft, stock } = await practice()
  await store.directory.setup({ operationId: randomUUID(), username: owner.username, password: randomUUID() })
  await store.workforce.save({
    id: randomUUID(), revision: 0, directoryRevision: 1, companyId: company.id,
    change: { kind: 'mapping', mapping: { bakeryId: bakery.id, outletId: cafe.id } },
  }, owner.username)
  const reportId = randomUUID()
  const revision = async () => (await store.inventory.read()).revision
  await store.inventory.save({
    action: 'dispose', operationId: reportId, revision: await revision(), receiptId: issue.receiptId,
    name: 'Wheat flour', kind: 'ingredient', quantity: 10, reason: 'Wet bag under inspection',
  }, owner.username)
  expect(await stock()).toMatchObject({ remaining: 10_000, available: 0 })
  await expect(supply.save(draft(1, issue), owner)).rejects.toThrow(/available/)
  await store.inventory.save({
    action: 'reject', operationId: randomUUID(), reportId, revision: await revision(),
  }, owner.username)
  await supply.save(draft(1, issue), owner)
  expect(await stock()).toMatchObject({ remaining: 9000, available: 9000 })
})
