import { expect, test } from 'vitest'
import { localOnly, localOperation, permits } from './operations'
import { procurementPrompt } from './procurementPrompt'

test('requests route locally to the same prefilled views, with access constrained before opening', () => {
  expect(procurementPrompt('Create indent for 2.5 kg of Wheat flour')).toEqual({
    action: 'indent', item: { kind: 'ingredient', name: 'Wheat flour', quantity: 2500 },
  })
  expect(procurementPrompt('Record quotation from City Mill for IND-2')).toEqual({
    action: 'quote', supplier: 'City Mill', source: { kind: 'indent', number: 2 },
  })
  expect(procurementPrompt('Show purchase orders')).toEqual({ action: 'purchasing', tab: 'order' })
  expect(procurementPrompt('Show orders')).toBeUndefined()
  expect(procurementPrompt('Show quotations')).toEqual({ action: 'purchasing', tab: 'quote' })
  expect(procurementPrompt('Create PO from Q-3')).toEqual({ action: 'order', source: { kind: 'quote', number: 3 } })
  expect(procurementPrompt('Receive invoice for PO-4')).toEqual({ action: 'receive', source: { kind: 'order', number: 4 } })
  for (const text of ['Show suppliers', 'Read invoice', 'Scan quotation', 'New indent', 'Show prices for Milk', 'Print PO-1']) {
    const request = localOperation(text)!
    expect(request?.task).toBe('inventory')
    expect(permits('chef', request)).toBe(true)
    expect(permits('cashier', request)).toBe(false)
  }
  for (const text of ['Add supplier City Mill', 'Edit supplier City Mill', 'Create PO from Q-3', 'Read PO', 'Close IND-2']) {
    const request = localOperation(text)!
    expect(permits('chef', request)).toBe(false)
    expect(permits('executive-chef', request)).toBe(true)
  }
})

test('unsupported purchasing prompts stay local and never execute a second action', () => {
  for (const text of ['Edit supplier City Mill and pay all', 'Send quotations by email', 'Read invoice; issue PO']) {
    expect(localOnly(text)).toBe(true)
    expect(localOperation(text)).toBeUndefined()
  }
  expect(localOperation('Show supplier balances')?.id).toBe('materials.bills')
  expect(localOperation('New supplier invoice from City Mill')?.id).toBe('materials.bills')
})
