import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test, vi } from 'vitest'
import type { MaterialItem } from '../../../shared/materialCatalog'
import type { SupplierOption } from '../../../shared/planning/suppliers'
import { SupplierComparison } from './SupplierComparison'

const item: MaterialItem = {
  source: 'custom', code: 'ING-0001', name: 'Flour', kind: 'ingredient', category: 'Staples',
}
const initial: SupplierOption = {
  supplier: 'Local mill', source: 'invoice', asOf: '2026-12-15', reference: 'CM-1', basisQuantity: 200,
  cost: 2000, eligibleCredit: false, leadDays: 0, late: false, outstanding: 0, committed: 0,
}
const open = vi.fn()

function render(options: SupplierOption[]) {
  return renderToStaticMarkup(createElement(SupplierComparison, { options, quantity: 100, item, open }))
}

test('compare timely, credit and low-cost options without opening a supplier or hiding a delay', () => {
  const credit = { creditDays: 30, availableCredit: 5000, eligibleCredit: true }
  const html = render([
    initial,
    { ...initial, ...credit, supplier: 'Credit choice', cost: 2100 },
    { ...initial, ...credit, supplier: 'Other mill', cost: 2600 },
    { ...initial, supplier: 'Late mill', cost: 1500, leadDays: 5, late: true },
  ])
  const [picks, others] = html.split('<details>')
  expect(picks).toContain('Totals include tax')
  expect(picks).toContain('Local mill')
  expect(picks).toContain('Based on 200 g')
  expect(picks).toContain('Credit choice')
  expect(picks).toContain('Credit option · 30 days credit · ₹50 available')
  expect(picks).toContain('₹6 more')
  expect(picks).toContain('Late mill')
  expect(picks).toContain('Likely late')
  expect(picks).toContain('Lowest estimate')
  expect(others).toContain('Other mill')
  expect(open).not.toHaveBeenCalled()
})

test('hide empty comparisons, show a single supplier only once and label missing data', () => {
  expect(render([])).toBe('')
  const html = render([{ ...initial, leadDays: undefined, creditDays: 1 }])
  expect(html).toContain('Confirm lead time')
  expect(html).toContain('1 day credit · Confirm limit')
  expect(html).not.toContain('Credit option')
  expect(html.match(/data-late=/g)).toHaveLength(1)
})
