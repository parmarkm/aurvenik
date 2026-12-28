import { randomUUID } from 'node:crypto'
import { expect, test } from 'vitest'
import { billingOwner as owner, walkIn } from '../../../tests/billingFixture'
import { cashier, practice } from '../../../tests/posSetup'

const bank = 'BANK.CUR'
const account = { kind: 'account', category: 'asset', code: bank, name: 'Bank current account' } as const
type Team = Awaited<ReturnType<typeof practice>>

async function enabled({ store }: Team, demandDraft: boolean) {
  const { scope, policy, revision } = await store.paymentSettings.read(owner)
  await store.paymentSettings.save({ id: randomUUID(), scope, revision, policy: { ...policy, demandDraft } }, owner)
}

async function invoice(team: Team) {
  const { store, save, company, cafe } = team
  const { revision } = await store.books.books()
  await store.books.saveBook({ id: randomUUID(), companyId: company.id, revision, change: account }, owner.username)
  return save({ kind: 'issue', order: {
    ...walkIn(cafe.id), settlement: 'credit', consent: 'DPDP-1',
    buyer: { name: 'Practice buyer', state: '27', pin: '411001', address: 'Example Road' },
  } })
}

function receive(invoice: string, amount: number, reference = 'DD-801') {
  return { action: 'receive', id: randomUUID(), invoice, bank: 'Example Bank', reference, amount } as const
}

test('PAY-05D · pending draft reserves the invoice, and clearance posts once to bank and receivables', async () => {
  const team = await practice()
  const { store, read, draft } = team
  const source = await invoice(team)
  const total = source.document!.totals.payable
  const input = receive(source.id, 8000)
  const register = store.demandDrafts
  await expect(register.read(cashier)).rejects.toMatchObject({ statusCode: 403 })
  await expect(register.save(input, owner)).rejects.toThrow('Enable demand draft')
  await enabled(team, true)
  const original = await store.books.books()
  const [pending, retry] = await Promise.all([register.save(input, owner), register.save(input, owner)])
  expect(retry).toEqual(pending)
  expect(await store.books.books()).toEqual(original)
  expect((await read()).rows.find(row => row.id === source.id)?.outstanding).toBe(total)
  expect((await register.read(owner)).invoices).toMatchObject([{ id: source.id, available: total - 8000 }])
  await expect(register.save(receive(source.id, 1000), owner)).rejects.toThrow('already recorded')
  await expect(register.save(receive(source.id, total - 7999, 'DD-802'), owner)).rejects.toThrow('balance')
  const credit = await draft({ kind: 'credit', original: source.id, reason: 'Review discount', line: 1, amount: 7000 })
  await expect(store.billing.preview(credit, owner)).rejects.toThrow('pending or cleared')
  await verifyClearance(team, source.id, input.id, total)
}, 75_000)

async function verifyClearance(team: Team, invoiceId: string, draft: string, total: number) {
  const { store, read } = team
  const register = store.demandDrafts
  await enabled(team, false)
  const command = { action: 'clear', id: randomUUID(), draft, account: bank } as const
  await expect(register.save({ ...command, account: 'AR.CASH' }, owner)).rejects.toThrow('bank asset')
  const recorded = await register.save(command, owner)
  expect(await register.save(command, owner)).toEqual(recorded)
  await expect(register.save({ ...command, id: randomUUID() }, owner)).rejects.toMatchObject({ statusCode: 409 })
  const books = await store.books.books()
  expect(books.entries.filter(row => row.id === command.id)).toMatchObject([{ change: { lines: [
    { code: bank, side: 'debit', paise: 8000 }, { code: 'AR.DUE', side: 'credit', paise: 8000 },
  ] } }])
  expect((await read()).rows.find(row => row.id === invoiceId)?.outstanding).toBe(total - 8000)
  expect((await store.closing.view(false)).preview).toMatchObject({ cash: 0, orders: 0, creditOrders: 1 })
  const events = (await store.activity.read({ search: 'Demand draft' })).events
  expect(events).toHaveLength(2)
  expect(JSON.stringify(events)).not.toMatch(/DD-801|Practice buyer/)
}

test('PAY-05D · returning a draft releases the allocation and leaves the journal untouched', async () => {
  const team = await practice()
  const source = await invoice(team)
  await enabled(team, true)
  const { demandDrafts, books } = team.store
  const receipt = await demandDrafts.save(receive(source.id, 5000), owner)
  const before = await books.books()
  const command = { action: 'return', id: randomUUID(), draft: receipt.id, reason: 'Bank returned the instrument' } as const
  const returned = await demandDrafts.save(command, owner)
  expect(await demandDrafts.save(command, owner)).toEqual(returned)
  expect(await books.books()).toEqual(before)
  expect((await demandDrafts.read(owner)).invoices[0].available).toBe(source.document!.totals.payable)
}, 60_000)
