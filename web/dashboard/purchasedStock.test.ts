import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import type { ClosingStock } from '../../shared/closing'
import { dashboardPrompt, type DashboardBatch } from '../../shared/dashboard'
import { CloseCounts } from '../closing/CloseCounts'
import { BatchStock } from './BatchStock'
import { inFilter, searchBatches } from './view'

const today = '2026-12-16'
const row: ClosingStock = {
  batch: 2, name: 'Juice', purchase: { lot: 'B-25', received: 6 }, produced: 0, sold: 2, outlet: 3, bakery: 0,
  waste: 1, pendingWaste: 0, reserved: 1, transit: 0,
}
const lot: DashboardBatch = {
  ...row, number: row.batch, productId: 'juice', planned: 0, expired: false, expiry: today,
  availableBakery: 0, availableOutlet: 2, requested: 0,
}

test('dashboard lot lookup works by prompt or search and keeps expiry and waste alerts out of the production queue', () => {
  const query = dashboardPrompt('Show dashboard for lot B-25')!
  const second = { ...lot, number: 3, purchase: { lot: '00001234', received: 6 } }
  const rows = [lot, second]
  expect(searchBatches(rows, query.search)).toEqual([lot])
  expect(searchBatches(rows, 'B-25')).toEqual([lot])
  expect(searchBatches(rows, '00001234')).toEqual([second])
  expect(inFilter(lot, 'production', today)).toBe(false)
  expect(inFilter(lot, 'expiry', today)).toBe(true)
  expect(inFilter(lot, 'waste', today)).toBe(true)
  const data = { today, day: today, asOf: today + 'T12:30:00Z', cutoff: '00:00', batches: [lot] }
  const html = renderToStaticMarkup(createElement(BatchStock, { data, query, apply: () => {} }))
  expect(html).toContain('Supplier lot B-25')
  expect(html).toContain('Expires today')
  expect(html).toContain('<dt>Received</dt><dd>6')
  expect(html).toContain('<dt>Outlet</dt><dd>3<small>2 sellable')
  expect(html).toContain('<dt>Sold</dt><dd>2')
  expect(html).not.toContain('<dt>Produced</dt>')
})

test('close shows separate purchase quantities only when the count includes bought-in items', () => {
  const bread = { ...row, name: 'Loaf', batch: 1, purchase: undefined, produced: 6 }
  const close = (stock: ClosingStock[]) => renderToStaticMarkup(createElement(CloseCounts, { stock, counts: {} }))
  expect(close([bread])).not.toContain('Purchased')
  const html = close([bread, row])
  expect(html).toMatch(/Produced.*Purchased.*Sold to date/)
  expect(html).toContain('Supplier lot B-25')
  expect(html).toContain('<td>0</td><td>6</td><td>2</td>')
  expect(html).toContain('Expected 3')
})
