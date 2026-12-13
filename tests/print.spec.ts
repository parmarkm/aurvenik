import { openWorkspace } from './workspace'
import { expect, test, type Page } from '@playwright/test'
import type { Sale } from '../shared/contracts'

const sale: Sale = {
  number: 32, operationId: 'c32258e3-09b3-4a65-bb32-490d685f67f1',
  service: 'Dine in', total: 24000, createdAt: '2026-12-13T03:30:00Z',
  receiptInfo: { businessName: 'Cedar Café', address: 'West Road', phone: '9898989898', footer: 'Thank you!' },
  lines: [{ productId: 'coffee', name: 'Cappuccino', quantity: 2, price: 12000 }],
}

function button(page: Page, name: string) {
  return page.getByRole('button', { name, exact: true })
}

async function openSavedReceipt(page: Page, saved: Sale) {
  const data = { day: '2026-12-13', count: 1, total: saved.total, sales: [saved] }
  await page.route('**/api/sales/today', route => route.fulfill({ json: data }))
  await page.goto('/')
  await openWorkspace(page, 'Sales')
  await page.getByRole('button', { name: /#0032/ }).click()
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    let count = 0
    window.print = () => { document.documentElement.dataset.prints = String(++count) }
  })
})

test('only an explicit print click opens the system dialog after cash confirmation', async ({ page }) => {
  let checkouts = 0
  await page.route('**/api/checkout', route => {
    checkouts++
    return route.fulfill({ json: sale })
  })
  await page.goto('/')
  await button(page, 'Add Cappuccino').click()
  await button(page, 'Add Cappuccino').click()
  await button(page, 'Charge').click()
  await expect(button(page, 'Print receipt')).toHaveCount(0)
  await button(page, 'Confirm cash').click()
  await expect(button(page, 'Print receipt')).toBeVisible()
  await expect(page.locator('html')).not.toHaveAttribute('data-prints')
  await button(page, 'Print receipt').click()
  await expect(page.locator('html')).toHaveAttribute('data-prints', '1')
  await button(page, 'New order').click()
  await expect(button(page, 'Charge')).toBeDisabled()
  expect(checkouts).toBe(1)
})

test('a reprint uses the original receipt and never records a payment', async ({ page }) => {
  const writes: string[] = []
  await page.route('**/api/**', route => {
    if (route.request().method() === 'GET') return route.continue()
    writes.push(route.request().url())
    return route.abort()
  })
  await page.setViewportSize({ width: 320, height: 640 })
  await openSavedReceipt(page, sale)
  await expect(page.getByRole('dialog')).toContainText('Cedar Café')
  await expect(page.locator('html')).not.toHaveAttribute('data-prints')
  await button(page, 'Print receipt').click()
  await button(page, 'Print receipt').click()
  await expect(page.locator('html')).toHaveAttribute('data-prints', '2')
  await button(page, 'Done').click()
  await expect(page.getByTestId('daily-total')).toHaveText('₹240')
  expect(writes).toEqual([])
})

test('print media includes only the full receipt with no scrolling or controls', async ({ page }) => {
  const lines = Array.from({ length: 100 }, (_, index) => ({
    ...sale.lines[0], productId: String(index), name: 'Cappuccino ' + (index + 1),
  }))
  await openSavedReceipt(page, { ...sale, lines, total: sale.total * lines.length })
  await page.emulateMedia({ media: 'print' })
  await expect(page.getByRole('button')).toHaveCount(0)
  await expect(page.locator('#root')).toBeHidden()
  const receipt = page.getByRole('dialog')
  await expect(receipt).toHaveCSS('overflow', 'visible')
  await expect(receipt).toHaveCSS('position', 'static')
  await expect(page.locator('body')).toHaveCSS('overflow', 'visible')
  const width = await receipt.evaluate(element => element.getBoundingClientRect().width)
  expect(width).toBeLessThanOrEqual(273)
  const content = await receipt.innerText()
  for (const expected of ['Cedar Café', 'West Road', '9898989898', 'Demo receipt #0032', 'Dine in',
    '13 Dec 2026', 'IST', '2 × Cappuccino 100', '₹120 each', '₹240', '₹24,000', 'Paid in cash', 'Thank you!']) {
    expect(content).toContain(expected)
  }
})

test('Ask AI brings up the same saved receipt and waits for the cashier to print', async ({ page }) => {
  await page.route('**/api/status', route => route.fulfill({ json: { assistant: true } }))
  await page.route('**/api/assistant', route => {
    expect(route.request().postDataJSON()).toEqual({ prompt: 'Print receipt #0032' })
    return route.fulfill({ json: { day: '2026-12-13', total: sale.total, count: 1, receipt: sale } })
  })
  await page.goto('/')
  await button(page, 'Ask AI').click()
  await page.getByLabel("AI request").fill('Print receipt #0032')
  await button(page, 'Ask').click()
  await expect(page.getByRole('dialog')).toContainText('Demo receipt #0032')
  await expect(page.locator('html')).not.toHaveAttribute('data-prints')
  await button(page, 'Print receipt').click()
  await expect(page.locator('html')).toHaveAttribute('data-prints', '1')
  await button(page, 'Done').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})
