import { randomUUID } from 'node:crypto'
import type { openStore } from '../server/store'
import { suggestedCodes } from '../shared/payableJournal'
import type { PayableChange, PayableInput } from '../shared/payables'
import { prepareSites } from './sites-fixture'

type Store = Awaited<ReturnType<typeof openStore>>
export const date = '2026-12-20'
export const payableClock = () => new Date(date + 'T09:30:00Z')
export const supplier = 'Mill Sample'
export const gstin = '27ABCDE1234F2Z5'
const username = 'fixture-owner'
export const payableOwner = { username, role: 'admin' } as const
const code = 'ING-0001'
const invoiceNumber = 'PAY-001'
const period = { from: '2026-04-01', through: '2027-03-31' }
const tax = { cgst: 9000, sgst: 9000, igst: 0, cess: 0 }

async function sourceCheck(store: Store, companyId: string, siteId: string) {
  await store.tax.saveRule({
    id: randomUUID(), revision: 0, companyId, rule: {
      ...period, flow: 'purchase', activity: 'bakery', supply: 'goods', siteId, item: code,
      code: '1101', treatment: 'taxable', gstBps: 1800, cessBps: 0, reverse: false,
      authority: 'Test only', source: 'Exercise', jurisdiction: 'Example', conditions: 'Purchase',
      example: 'Sample tax of 180 on 1000', reviewer: 'Practice reviewer',
    },
  }, username)
  return store.tax.saveCheck({
    id: randomUUID(), revision: 1, companyId, tradingName: 'Aurvenik', document: {
      siteId, activity: 'bakery', flow: 'purchase', date, buyer: 'registered', counterparty: supplier,
      supplierState: '27', shipFrom: '27', recipientState: '27', reference: invoiceNumber,
      destinationId: '', valuation: '', roundRupee: false, lines: [{
        item: code, amount: 100000, discount: 0, inclusive: false, actual: { ...tax, utgst: 0 },
        supply: 'goods', place: 'delivery', placeState: '27',
      }],
    },
  }, username)
}

async function companySetup(store: Store) {
  const sites = await prepareSites(store)
  const companyId = sites.company.id
  for (const site of [sites.bakery, sites.cafe]) {
    await store.company.recordRegistration({
      id: randomUUID(), siteId: site.id, status: 'registered', gstin: '27ABCDE1234F1Z5', ...period,
    }, username)
  }
  await store.books.saveBook({
    companyId, id: randomUUID(), revision: 0, change: { kind: 'period', start: period.from, end: period.through },
  }, username)
  await store.procurement.save({
    action: 'supplier', supplier, gstin, creditDays: 30, active: true, operationId: randomUUID(),
  }, username)
  const check = await sourceCheck(store, companyId, sites.bakery.id)
  return { ...sites, siteId: sites.bakery.id, checkId: check.id }
}

async function purchase(store: Store, siteId: string) {
  const receiptId = randomUUID(), billId = randomUUID()
  await store.supply.save({
    siteId, operationId: receiptId, revision: 0, change: {
      action: 'delivery', supplier, code, reference: 'DEL-01', date, lot: 'FLOUR-01', accepted: 10_000_000, damaged: 0,
    },
  }, payableOwner)
  const invoice = () => store.supply.save({
    siteId, operationId: billId, revision: 1, change: {
      action: 'invoice', supplier, invoiceNumber, gstin, invoiceDate: date,
      lines: [{ ...tax, receiptId, quantity: 10_000_000, base: 100000, discount: 0, freight: 0 }],
    },
  }, payableOwner)
  return { receiptId, billId, invoice }
}

export async function setupPayables(store: Store, withMapping = true, withInvoice = true) {
  const setup = await companySetup(store)
  const source = await purchase(store, setup.siteId)
  if (withInvoice) await source.invoice()
  const read = () => store.payables.read(payableOwner)
  async function proposal(change: PayableChange): Promise<PayableInput> {
    const { token, revision } = await read()
    return { operationId: randomUUID(), revision, token, companyId: setup.company.id, change }
  }
  const save = async (change: PayableChange) => store.payables.save(await proposal(change), payableOwner)
  if (withMapping) await save({ action: 'setup', mapping: suggestedCodes, date, reason: 'Practice chart' })
  const post = {
    action: 'postBill', siteId: setup.siteId, billId: source.billId, checkId: setup.checkId, date,
    supplierGstin: gstin, due: '2027-01-19', evidence: 'Filed PAY-001', destination: 'inventory', reason: 'Reviewed',
  } as const
  return { ...setup, ...source, read, proposal, save, post }
}
