import { openWorkspace } from './workspace'
import { expect, test, type Page } from '@playwright/test'
import type { SalesSummary } from '../shared/contracts'
import { productSales } from '../shared/productSales'
import { defaultSettings } from '../shared/settings'

const data: SalesSummary = {
  day: '2026-12-13', total: 30000, count: 2, sales: [
    {
      number: 2, operationId: 'b', createdAt: '2026-12-13T09:30:00Z', service: 'Takeaway', total: 20000,
      lines: [{ productId: 'cake', name: 'Pineapple Cake', price: 20000, quantity: 1 }],
    },
    {
      number: 1, operationId: 'a', createdAt: '2026-12-13T08:30:00Z', service: 'Dine in', total: 10000,
      lines: [{ productId: 'chai', name: 'Masala Chai', price: 5000, quantity: 2 }],
    },
  ],
}

function button(page: Page, name: string) {
  return page.getByRole('button', { name, exact: true })
}

async function openReport(page: Page) {
  const settings = { ...defaultSettings, ai: { ...defaultSettings.ai, enabled: true, model: 'default' } }
  await page.route('**/api/settings', route => route.fulfill({ json: settings }))
  await page.route('**/api/status', route => route.fulfill({ json: { assistant: true } }))
  await page.route('**/api/sales/today', route => route.fulfill({ json: data }))
  await page.goto('/')
  await openWorkspace(page, 'Sales')
  await button(page, 'Products').click()
  await expect(page.getByTestId('daily-total')).toHaveText('₹300')
}

test('the screen and a typed question show identical ranked product sales', async ({ page }) => {
  const prompt = 'Give me product by sales for today'
  await page.route('**/api/assistant', route => {
    expect(route.request().postDataJSON()).toEqual({ prompt })
    return route.fulfill({ json: productSales(data) })
  })
  await openReport(page)
  const rows = page.getByRole('row')
  await expect(rows.nth(1)).toContainText('Pineapple Cake')
  await expect(rows.nth(1).getByRole('cell')).toHaveText(['1', '1', '₹200'])
  await button(page, 'Rank by quantity').click()
  await expect(rows.nth(1)).toContainText('Masala Chai')
  await page.getByLabel('Search sold products').fill('cake')
  await expect(rows).toHaveCount(2)
  await expect(rows.nth(1)).toContainText('Pineapple Cake')
  await button(page, 'Ask AI').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel("AI request").fill(prompt)
  await button(page, 'Ask').click()
  await expect(dialog.getByRole('status')).toContainText('₹300')
  await expect(dialog.getByRole('row').nth(1)).toContainText('Pineapple Cake')
  await expect(dialog.getByRole('row').nth(2).getByRole('cell')).toHaveText(['2', '1', '₹100'])
})

test('mobile staff can open product figures directly through an AI outage', async ({ page }) => {
  await page.setViewportSize({ width: 350, height: 740 })
  await page.route('**/api/assistant', route => route.fulfill({ status: 503, json: { message: 'AI offline' } }))
  await openReport(page)
  await button(page, 'Ask AI').click()
  await button(page, 'Sales by product').click()
  await expect(page.getByRole('alert')).toContainText('AI offline')
  await button(page, 'View today’s sales directly').click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('row').nth(1)).toContainText('₹200')
  expect(await dialog.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true)
  await button(page, 'Close').click()
  await button(page, 'Receipts').click()
  await expect(page.getByText('#0001')).toBeVisible()
})

test('a quantity question starts with units and lets the cashier switch back to rupee sales', async ({ page }) => {
  await page.route('**/api/assistant', route => route.fulfill({ json: productSales(data) }))
  await openReport(page)
  await button(page, 'Ask AI').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel("AI request").fill('Rank products by quantity today')
  await button(page, 'Ask').click()
  await expect(dialog.getByRole('row').nth(1)).toContainText('Masala Chai')
  await button(page, 'Rank by sales').click()
  await expect(dialog.getByRole('row').nth(1)).toContainText('Pineapple Cake')
})
