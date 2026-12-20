import { expect, test, vi } from 'vitest'
import { askAssistant } from '../server/assistant'
import { checkRoute } from '../server/assistant/promptAccess'
import { localOnly, localOperation, permits } from './operations'
import { procurementPrompt } from './procurementPrompt'
import { purchaseLines } from './purchaseLines'

const details = 'Add supplier City Mill with contact Priya, phone +91 98989 98989, email priya@example.test, ' +
  'GSTIN 29abcde1234f1z1, address No 10 Station Road, lead 2 days, credit 30 days, ' +
  'credit limit ₹1,200.50, notes Morning delivery, active'

test('supplier and order details stay local and require a manager before review', () => {
  expect(procurementPrompt(details)).toEqual({
    action: 'supplier', name: 'City Mill', suggestion: { intent: 'create', values: {
      contact: 'Priya', phone: '+91 98989 98989', email: 'priya@example.test', gstin: '29ABCDE1234F1Z1',
      address: 'No 10 Station Road', leadDays: 2, creditDays: 30, creditLimit: 120050,
      notes: 'Morning delivery', active: true,
    } },
  })
  for (const text of [details, 'Issue PO to City Mill for 1 kg of Milk at ₹100/kg', 'Close PO-4 because duplicate']) {
    expect(localOnly(text)).toBe(true)
    const op = localOperation(text)!
    expect(op).toMatchObject({ task: 'inventory', policy: 'review', access: 'reviewStock' })
    expect(permits('admin', op)).toBe(true)
    expect(permits('chef', op)).toBe(false)
    expect(permits('cashier', op)).toBe(false)
  }
})

test('quote metadata and quantities can be prepared against a named indent without a PO privilege', () => {
  const text = 'Record quote from City Mill for IND-2 with 2.5 kg of Flour at ₹50/kg, reference CM-1, date 2026-12-20'
  expect(procurementPrompt(text)).toMatchObject({
    action: 'quote', source: { kind: 'indent', number: 2 },
    terms: { reference: 'CM-1', date: '2026-12-20' }, lines: [{ quantity: 2500, amount: 12500, tax: 0 }],
  })
  expect(permits('chef', localOperation(text)!)).toBe(true)
})

test('prices require an explicit compatible unit and an exact paise amount', () => {
  expect(purchaseLines('500 g of Flour at ₹1,200.50/kg plus ₹5.50 tax')).toMatchObject([
    { quantity: 500, amount: 60025, tax: 550 },
  ])
  for (const text of [
    '1 g of Flour at ₹0.10/kg', '2 kg of Flour at ₹5/unit', '5 units of Cup at ₹3/g',
    '2 kg of Flour at 5', '2 kg of Flour at ₹5/kg plus ₹4.125 tax', '1.2 units of Cup at ₹2/unit',
    '2 kg of Flour at ₹5/kg and 1 kg of Sugar', '2 kg of Flour at ₹0/kg',
  ]) expect(purchaseLines(text), text).toBeUndefined()
})

test('invalid dates, malformed supplier terms and compound changes stay local without a partial draft', () => {
  for (const text of [
    'Add supplier City Mill with phone abc', 'Edit supplier City Mill with inactive, active',
    'Edit supplier City Mill with lead 366 days', 'Add supplier City Mill with credit limit ₹1.234',
    'Create indent for 5 units of Box with needed by 2026-02-29',
    'Record quote from City Mill with reference CM-1, reference CM-2',
    'Create PO to City Mill with date 2026-12-20', 'Create PO from Q-2 with 5 kg of Sugar at ₹5/kg',
    'Create PO to City Mill for 2 kg of Wheat flour at ₹50/kg and pay all',
    'Close PO-1 because cancel and issue PO-2', 'Close Q-3 because changed; confirm',
  ]) {
    expect(procurementPrompt(text), text).toBeUndefined()
    expect(localOnly(text), text).toBe(true)
    expect(localOperation(text), text).toBeUndefined()
  }
})

test('sensitive supplier drafts never reach inference or a different tool, even if incomplete', async () => {
  const fetch = vi.fn()
  const config = { baseUrl: 'http://localhost:4000', requiresKey: false, model: 'default' }
  vi.stubGlobal('fetch', fetch)
  try {
    expect(checkRoute('', details, 'executive-chef')).toEqual({ destination: 'inventory' })
    expect(checkRoute('/order', details, 'admin')).toEqual({ invalid: true })
    expect(() => checkRoute('', details, 'chef')).toThrow(/cannot perform/)
    await expect(askAssistant(details, vi.fn(), config)).resolves.toEqual({ task: 'inventory' })
    const incomplete = 'Add supplier City Mill with GSTIN 29abcde'
    await expect(askAssistant(incomplete, vi.fn(), config)).rejects.toMatchObject({ statusCode: 422 })
    expect(fetch).not.toHaveBeenCalled()
  } finally { vi.unstubAllGlobals() }
})
