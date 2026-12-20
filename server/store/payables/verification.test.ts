import { randomUUID } from 'node:crypto'
import { beforeAll, expect, test } from 'vitest'
import { advances, previewPayable, type PayableBook, type PayableChange } from '../../../shared/payables'
import { date, payableClock, payableOwner, setupPayables, supplier } from '../../../tests/payableFixture'
import { openStore } from '../index'

type Store = Awaited<ReturnType<typeof openStore>>
type Practice = Awaited<ReturnType<typeof setupPayables>>
const actor = payableOwner.username
const reason = 'Review records'

async function partialAdvance(store: Store, { save, billId }: Practice) {
  const other = 'Dairy Sample'
  await store.procurement.save({
    action: 'supplier', operationId: randomUUID(), supplier: other, gstin: '27ABCDE1234F3Z5', active: true, creditDays: 30,
  }, actor)
  const payment = { action: 'advance', amount: 25000, reference: 'ADV', date, reason } as const
  const { operationId: foreign } = await save({ ...payment, supplier: other })
  const { operationId: advanceId } = await save({ ...payment, supplier })
  const use = { action: 'applyAdvance', advanceId, billId, date, reason } as const
  await save({ ...use, amount: 10000, reference: 'Used' })
  return { foreign, remaining: { ...use, amount: 15000, reference: 'Final' } }
}

async function yearBoundary(store: Store, { company, siteId, read, post }: Practice) {
  const start = '2027-04-01', end = '2028-03-31'
  await store.books.saveBook({
    companyId: company.id, id: randomUUID(), revision: (await read()).books.revision, change: { kind: 'period', start, end },
  }, actor)
  await store.company.recordRegistration({
    id: randomUUID(), siteId, status: 'registered', gstin: '27ABCDE1234F1Z5', from: start, through: end,
  }, actor)
  async function alias(name: string, invoiceDate: string) {
    const billId = randomUUID()
    await store.materialBills.receive({
      operationId: billId, supplier: name, invoiceNumber: 'pay- 001', invoiceDate,
      lines: [{ code: 'ING-0001', quantity: 10000, amount: 100000, tax: 18000 }],
    }, actor)
    return { ...post, billId, date: '2027-04-02', due: '2027-04-20', checkId: undefined }
  }
  return { march: await alias('Mill Trading', '2027-03-31'), april: await alias('Mill Limited', start) }
}

// Capture independent read models. Each assertion below exercises the public preview without mutating the database.
async function fixture() {
  let now = payableClock()
  const store = await openStore(undefined, () => now)
  try {
    const setup = await setupPayables(store)
    const { cafe, post, read, save } = setup
    const source = await read()
    await save(post)
    const partial = await partialAdvance(store, setup)
    now = new Date('2027-04-02T09:30:00Z')
    const boundary = await yearBoundary(store, setup)
    return { source, cafe, post, ...partial, ...boundary, book: await read() }
  } finally { await store.close() }
}

let data: Awaited<ReturnType<typeof fixture>>
beforeAll(async () => { data = await fixture() }, 90000)

function preview(book: PayableBook, change: PayableChange) {
  const { revision, token } = book
  return previewPayable(book, { revision, token, change, operationId: randomUUID(), companyId: book.books.company!.id })
}

test('AP-03 · an invoice cannot move to a different site or supplier GSTIN', () => {
  const { source, cafe, post } = data
  expect(preview(source, post).fiscalYear).toBe(2026)
  expect(() => preview(source, { ...post, siteId: cafe.id })).toThrow(/original invoice site/)
  expect(() => preview(source, { ...post, supplierGstin: '27ABCDE1234F3Z5' })).toThrow(/supplier GSTIN/)
  expect(() => preview({ ...source, registrations: [] }, post)).toThrow(/registration status/)
})

test('AP-03,08 · a wrong assessment, recipient registration or tax split cannot substantiate the same total', () => {
  const { source, post } = data
  const ref = structuredClone(source)
  ref.checks[0].document.reference = 'PAY-002'
  expect(() => preview(ref, post)).toThrow(/purchase assessment/)
  const registration = structuredClone(source)
  registration.checks[0].result.registration.id = randomUUID()
  expect(() => preview(registration, post)).toThrow(/GST registration/)
  const heads = structuredClone(source)
  heads.checks[0].document.lines[0].actual = { cgst: 0, sgst: 0, utgst: 0, igst: 18000, cess: 0 }
  expect(() => preview(heads, post)).toThrow(/supplier and GST components/)
})

test('AP-03 · a late March invoice under another supplier name retains its original GSTIN and financial year', () => {
  const { book, march, april } = data
  expect(() => preview(book, march)).toThrow(/financial year are already posted/)
  expect(preview(book, april).fiscalYear).toBe(2027)
})

test('AP-04,05 · a partial application cannot reuse another supplier’s advance or overspend a paisa', () => {
  const { book, foreign, remaining } = data
  expect(advances(book).find(row => row.advanceId === remaining.advanceId)?.remaining).toBe(15000)
  expect(() => preview(book, { ...remaining, advanceId: foreign })).toThrow(/same supplier/)
  expect(() => preview(book, { ...remaining, amount: 15001 })).toThrow(/unused amount/)
  expect(() => preview(book, { ...remaining, reference: 'u sed' })).toThrow(/already recorded/)
  expect(preview(book, remaining).settlement?.amount).toBe(15000)
})

test('AP-03 · block recipient liabilities even on an unlinked assessment and check rounded totals', () => {
  const { source, post } = data
  const rcm = structuredClone(source)
  rcm.checks[0].result.lines[0].recipient = 18000
  expect(() => preview(rcm, post)).toThrow(/Reverse charge/)
  expect(() => preview(rcm, { ...post, checkId: undefined })).toThrow(/Reverse charge/)
  const rounded = structuredClone(source)
  rounded.checks[0].result.totals!.payable--
  expect(() => preview(rounded, post)).toThrow(/rounding/)
})

test('AP-04 · the same trading name cannot transfer an advance between GSTINs', () => {
  const { book, remaining } = data
  const conflict = structuredClone(book)
  const original = conflict.suppliers.find(row => row.action === 'supplier' && row.supplier === supplier)
  if (original?.action !== 'supplier') throw new Error('Supplier fixture missing')
  original.gstin = '27ABCDE1234F3Z5'
  expect(() => preview(conflict, remaining)).toThrow(/supplier GSTIN/)
})

test('AP-08 · ambiguous territory split requires an exact tax check to classify the heads', () => {
  const { source, post } = data
  const book = structuredClone(source)
  const invoice = book.supply.find(item => item.operationId === post.billId)?.change
  if (invoice?.action !== 'invoice') throw new Error('Invoice fixture missing')
  const supplierGstin = '04ABCDE1234F2Z5'
  invoice.gstin = supplierGstin
  const proposal = preview(book, { ...post, checkId: undefined, supplierGstin })
  expect(proposal.taxes![0].credit.components).toBeUndefined()
  expect(proposal.taxes![0].credit.pending).toBe(18000)
  const check = book.checks[0].document
  check.supplierState = '04'
  check.lines[0].actual = { cgst: 9000, sgst: 0, utgst: 9000, igst: 0, cess: 0 }
  expect(preview(book, { ...post, supplierGstin }).taxes![0].credit.components).toEqual(check.lines[0].actual)
})
