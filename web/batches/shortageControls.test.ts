import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import type { BatchPlan } from '../../shared/batches'
import { OutletReceiptForm } from './OutletReceiptForm'
import { ReplenishmentDetails } from './Replenishments'
import { shortageLabels } from './shortageLabels'

const manufactured = '2026-12-15'
const expiry = '2026-12-22'
const plan: BatchPlan = {
  operationId: 'batch', number: 1, productId: 'bread', name: 'Bread', ingredients: [],
  menuRevision: 0, recipeRevision: 1, quantity: 10, days: 7, manufactured, expiry,
  output: { quantity: 10, manufactured, expiry },
  dispatches: [{ operationId: 'sent', quantity: 3, dispatchedAt: manufactured }],
  receipts: [{ operationId: 'received', quantity: 2, receivedAt: manufactured, fromDispatch: true }],
  replenishments: [{ operationId: 'request', quantity: 1, sent: 0, requestedAt: manufactured }],
  shortages: { bakery: { pending: 2, missing: 1 }, outlet: { pending: 1, missing: 0 } },
}
const saved = () => { throw new Error('Rendering must leave stock unchanged') }

test('a bakery shortage limits dispatch and requests while the unit in transit can still arrive', () => {
  const send = renderToStaticMarkup(createElement(OutletReceiptForm, { plan, saved, dispatch: true, initial: 5 }))
  const receive = renderToStaticMarkup(createElement(OutletReceiptForm, { plan, saved, initial: 1 }))
  const request = renderToStaticMarkup(createElement(ReplenishmentDetails, { plan, saved, initial: 4 }))
  expect(send).toContain('max="4"')
  expect(send).toMatch(/<button[^>]*disabled/)
  expect(receive).toContain('max="1"')
  expect(receive).toMatch(/<option value="1" selected/)
  expect(receive).toContain('Confirm outlet receipt')
  expect(receive).not.toContain('disabled')
  expect(request).toContain('max="3"')
  expect(request).toMatch(/<button[^>]*disabled[^>]*>Send replenishment request/)
})

test('only outstanding holds and confirmed losses have location-specific labels', () => {
  expect(shortageLabels()).toEqual([])
  expect(shortageLabels(plan.shortages)).toEqual([
    'Bakery · 2 short, awaiting review', 'Bakery · 1 confirmed missing', 'Outlet · 1 short, awaiting review',
  ])
})
