import { expect, test, vi } from 'vitest'
import type { ProcurementEntry } from '../../../shared/procurement'
import { procurementPrompt } from '../../../shared/procurementPrompt'
import { blankLine } from '../bills/billDraft'
import { routePurchase } from '../routePurchase'
import type { PurchaseView } from '../purchasing'
import { start, review } from './draft'
import type { Data } from './model'

const today = '2026-12-20'
const id = '20261218-1020-4856-87d5-000000000002'
const supplier: ProcurementEntry<'supplier'> = {
  action: 'supplier', supplier: 'City Mill', active: true, createdAt: today,
  actor: 'owner', operationId: '20261218-1020-4856-87d5-000000000001', number: 1,
}
const items = [
  { name: 'Wheat flour', kind: 'ingredient', code: 'ING-1', source: 'starter', category: 'Flour' },
  { name: 'Bread bag', kind: 'packaging', code: 'PKG-1', source: 'starter', category: 'Bag' },
] as const

function fixture(): Data {
  return {
    records: [supplier],
    book: {
      items: [...items], procurement: [supplier], settlements: [], bills: [],
      view: { revision: '1', balances: [], movements: [], reviews: [] },
    },
  }
}

function route(text: string, data: Data) {
  const nav = {
    purchasing: vi.fn<(draft: PurchaseView) => void>(), notify: vi.fn(), editSupplier: vi.fn(),
    readDocument: vi.fn(), receive: vi.fn(), suppliers: vi.fn(),
  }
  const command = procurementPrompt(text)
  expect(command).toBeDefined()
  routePurchase(command!, data.book, nav)
  return nav
}

const priced = '2.5 kg of Wheat flour at ₹60/kg plus ₹5 tax, 10 units of Bread bag at ₹2.50/unit'
const quote = 'Record quotation from City Mill for ' + priced + ' with reference CM-4, date 19/12/2026, valid until 2026-12-25'

test('a priced prompt and manual entry produce the same review, including tax, with no save', () => {
  const data = fixture()
  const nav = route(quote, data)
  const suggested = start(nav.purchasing.mock.calls[0][0].request!, data, today)
  const manual = start({
    action: 'quote', supplier: 'City Mill', reference: 'CM-4', date: '2026-12-19', validUntil: '2026-12-25',
  }, data, today)
  manual.lines = [
    { ...blankLine('Wheat flour'), quantity: '2.5', unit: 'kg', amount: '150', tax: '5' },
    { ...blankLine('Bread bag'), quantity: '10', amount: '25' },
  ]
  expect(review(suggested, data, id, today)).toEqual(review(manual, data, id, today))
  expect(review(suggested, data, id, today)).toMatchObject({
    lines: [{ quantity: 2500, amount: 15000, tax: 500 }, { quantity: 10, amount: 2500, tax: 0 }],
  })
  suggested.lines[0].quantity = '0'
  expect(review(suggested, data, id, today)).toMatch(/line 1/)
  expect(data.book.procurement).toEqual([supplier])
})

test('POs and indents prefill dates and notes, keeping validation and case', () => {
  const data = fixture()
  const terms = ' with needed by 2026-12-21, notes Deliver before 8 AM'
  for (const text of ['Create PO to City Mill for ' + priced, 'Raise indent for 2 kg of ING-1 and 5 units of Bread bag']) {
    const nav = route(text + terms, data)
    const draft = start(nav.purchasing.mock.calls[0][0].request!, data, today)
    expect(review(draft, data, id, today)).toMatchObject({ neededBy: '2026-12-21', notes: 'Deliver before 8 AM' })
    expect(review(draft, data, id, '2026-12-22')).toMatch(/today or later/)
  }
})

test('no partial draft for an unknown, ambiguous, repeated or mismatched material', () => {
  for (const name of ['Flour', 'Unknown', 'ING-1', 'Bread bag', 'Salt']) {
    const data = fixture()
    data.book.items.push(...['ING-7', 'ING-8'].map(code => ({ ...items[0], name: 'Salt', code })))
    const nav = route('Create indent for 2 kg of Wheat flour, 1 kg of ' + name, data)
    expect(nav.purchasing).not.toHaveBeenCalled()
    expect(nav.notify).toHaveBeenCalledOnce()
  }
})

test('edit suggestions require a unique existing supplier and new suggestions never overwrite', () => {
  const data = fixture()
  for (const text of ['Edit supplier City', 'Add supplier City Mill']) {
    const nav = route(text + ' with inactive', data)
    expect(nav.notify).toHaveBeenCalledOnce()
    expect(nav.editSupplier).not.toHaveBeenCalled()
  }
  const nav = route('Edit supplier city mill with inactive, lead time 1 day', data)
  expect(nav.editSupplier).toHaveBeenCalledWith('city mill', { intent: 'edit', values: { active: false, leadDays: 1 } })
  expect(supplier.active).toBe(true)
})

test('closing uses the exact document and only suggests the reason', () => {
  const data = fixture()
  const order: ProcurementEntry<'order'> = {
    ...supplier, action: 'order', operationId: id, number: 7,
    lines: [{ code: 'ING-1', quantity: 2500, amount: 15000, tax: 500 }],
  }
  data.book.procurement!.push(order)
  const text = 'Close PO-7 because Out of stock'
  expect(route(text, data).purchasing).toHaveBeenCalledWith({ closeTargetId: id, closeReason: 'Out of stock' })
  data.book.procurement!.push(order)
  expect(route(text, data).purchasing).not.toHaveBeenCalled()
})
