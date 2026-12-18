import { expect, test } from 'vitest'
import type { MaterialBill } from '../../../shared/materialBills'
import type { MaterialSettlement } from '../../../shared/materialSettlement'
import { procurementAccess, procurementPrompt } from '../../../shared/procurementPrompt'
import type { Profile } from './directory'
import { searchSuppliers, supplierDirectory, supplierStatus } from './directory'
import { lookupProfile, reviewSupplier } from './supplierDraft'

const createdAt = '2026-12-18T09:00:00Z'
const initial: Profile = {
  operationId: crypto.randomUUID(), action: 'supplier', actor: 'Owner', createdAt, number: 1,
  supplier: 'City Mill', active: true, phone: '+91 9988 123456', gstin: '24ABCDT4241Z5ZV',
}
const latest: Profile = {
  ...initial, previousId: initial.operationId, operationId: crypto.randomUUID(), number: 2, active: false,
  email: 'contact@example.com', contact: 'Riya',
}

function invoice(supplier: string, invoiceNumber: string): MaterialBill {
  return {
    supplier, invoiceNumber, operationId: crypto.randomUUID(), invoiceDate: '2026-12-18',
    subtotal: 1000, tax: 0, total: 1000, receivedAt: createdAt, receivedBy: 'Baker',
    lines: [{
      receiptId: crypto.randomUUID(), name: 'Bread bag', code: 'PKG-1', kind: 'packaging',
      quantity: 10, amount: 1000, tax: 0,
    }],
  }
}

const one = invoice('City   Mill', 'ABC-01')
const two = invoice('CITY MILL', 'ABC-02')
const unregistered = invoice('Mill Supplies', 'ABC-03')
const payment: MaterialSettlement = {
  operationId: crypto.randomUUID(), action: 'payment', actor: 'Owner', at: createdAt, supplier: one.supplier,
  invoiceNumber: one.invoiceNumber, date: '2026-12-18', billId: one.operationId, reference: 'REF1', amount: 1000,
}
const returned: MaterialSettlement = {
  ...payment, operationId: crypto.randomUUID(), action: 'return', quantity: 5, reference: 'REF2',
  amount: 500, reason: 'Damaged', receiptId: one.lines[0].receiptId,
}
const source = { bills: [one, two, unregistered], settlements: [payment, returned] }
const records = [latest, initial]
const rows = supplierDirectory(records, source)

test('only the latest supplier profile appears, joined to names on prior bills without mutating them', () => {
  expect(rows).toHaveLength(2)
  expect(rows[0].profile).toEqual(latest)
  expect(rows[0].accounts.map(entry => entry.bill.supplier)).toEqual(['City   Mill', 'CITY MILL'])
  expect(rows[0].totals).toEqual({ total: 2000, credit: 500, due: 1000 })
  expect(rows[1].totals).toEqual({ total: 1000, credit: 0, due: 1000 })
  expect(supplierStatus(rows[1].profile)).toBe('Unregistered')
  expect(supplierDirectory([...records].reverse(), source)).toEqual(rows)
})

test('unbilled suppliers appear immediately, with no phantom purchase or balance', () => {
  const directory = supplierDirectory([initial], { bills: [], settlements: [] })
  expect(searchSuppliers(directory, '', 'Active')).toHaveLength(1)
  expect(searchSuppliers(directory, '', 'Outstanding')).toHaveLength(0)
  expect(directory[0].totals).toEqual({ total: 0, credit: 0, due: 0 })
})

test('contact, GSTIN, phone, invoice and independent supplier credit filters work', () => {
  for (const query of ['city mill', 'Riya', '24abcdt', '@example.com', '919988123456', 'abc-02']) {
    expect(searchSuppliers(rows, query, 'Inactive')).toEqual([rows[0]])
  }
  expect(searchSuppliers(rows, 'mill', 'Outstanding')).toEqual(rows)
  expect(searchSuppliers(rows, 'Mill', 'Unregistered')).toEqual([rows[1]])
  expect(searchSuppliers(rows, '', 'Supplier credit')).toEqual([rows[0]])
  expect(searchSuppliers(rows, 'nobody', '')).toEqual([])
})

function entry(name = 'Fresh Foods') {
  const form = new FormData()
  form.set('supplier', name)
  form.set('active', 'on')
  return form
}

test('manual and prompt-drafted names produce the same review and immutable supplier identity', () => {
  const id = crypto.randomUUID()
  const manual = reviewSupplier(entry('  Fresh Foods  '), undefined, records, id)
  const command = procurementPrompt('Add supplier Fresh Foods')
  if (command?.action !== 'supplier') throw Error('Expected a supplier prompt')
  expect(procurementAccess(command)).toBe('reviewStock')
  const prompt = reviewSupplier(entry(command.name), lookupProfile(records, command.name), records, id)
  expect(manual).toEqual(prompt)
  expect(prompt).toMatchObject({ action: 'supplier', active: true, supplier: 'Fresh Foods', operationId: id })
  const source = lookupProfile(records, 'CITY  MILL')
  expect(source).toEqual(latest)
  const change = reviewSupplier(entry('Rename ignored'), source, records, id)
  expect(change).toMatchObject({ supplier: 'City Mill', previousId: latest.operationId, active: true })
  expect(change).toHaveProperty('phone', undefined)
})

test('inactive or duplicate suppliers cannot be silently replaced by a new identity', () => {
  const id = crypto.randomUUID()
  expect(reviewSupplier(entry('city mill'), undefined, records, id)).toMatch(/already exists/i)
  expect(reviewSupplier(entry(), initial, records, id)).toMatch(/changed/i)
  const form = entry()
  form.set('gstin', initial.gstin!.toLowerCase())
  expect(reviewSupplier(form, undefined, records, id)).toMatch(/assigned/i)
  form.set('gstin', '27abcdt4241z5zv')
  form.delete('active')
  expect(reviewSupplier(form, undefined, records, id)).toMatchObject({ gstin: '27ABCDT4241Z5ZV', active: false })
})

test.each([
  ['phone', 'not a number'], ['email', 'invalid'], ['gstin', '123'], ['address', 'line\nbreak'],
])('invalid %s stops before confirmation', (key, value) => {
  const form = entry()
  form.set(key, value)
  expect(reviewSupplier(form, undefined, records, crypto.randomUUID())).toMatch(new RegExp(key, 'i'))
})

test('review, revise and clear terms with a paise-exact credit limit and same-day delivery', () => {
  const form = entry()
  form.set('leadDays', '0')
  form.set('creditDays', '30')
  form.set('creditLimit', '11750.29')
  const manual = reviewSupplier(form, undefined, [], crypto.randomUUID())
  expect(manual).toMatchObject({ leadDays: 0, creditDays: 30, creditLimit: 1175029 })
  if (typeof manual === 'string') throw Error(manual)
  const profile: Profile = { ...manual, number: 1, actor: 'Owner', createdAt }
  const command = procurementPrompt('Edit supplier Fresh Foods')
  if (command?.action !== 'supplier') throw Error('Expected an edit prompt')
  const existing = lookupProfile([profile], command.name)
  const revised = reviewSupplier(entry(), existing, [profile], crypto.randomUUID())
  expect(revised).toMatchObject({ previousId: manual.operationId, leadDays: undefined, creditDays: undefined, creditLimit: undefined })
  const suppliers = supplierDirectory([profile, ...records], source)
  expect(searchSuppliers(suppliers, '', 'Offers credit').map(row => row.name)).toEqual(['Fresh Foods'])
})

test.each([
  ['leadDays', '-1', 'delivery'], ['creditDays', '366', 'credit period'], ['creditDays', '2.5', 'credit period'],
  ['creditLimit', '100.333', 'credit limit'], ['creditLimit', '-10', 'credit limit'], ['leadDays', '1e2', 'delivery'],
])('invalid supplier term %s set to %s blocks review', (key, value, description) => {
  const form = entry()
  form.set(key, value)
  expect(reviewSupplier(form, undefined, [], crypto.randomUUID())).toContain(description)
})
