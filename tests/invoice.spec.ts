import { openWorkspace } from './workspace'
import { expect, test, type Page } from '@playwright/test'
import { catalog } from '../shared/catalog'
import type { Sale } from '../shared/contracts'
import { defaultSettings } from '../shared/settings'

const day = '2026-12-13'
const sale: Sale = {
  number: 32, operationId: 'c32258e3-09b3-4a65-bb32-490d685f67f1',
  service: 'Takeaway', total: 50457, createdAt: '2026-12-12T21:17:00Z',
  receiptInfo: { businessName: 'Cedar Café', address: 'West Road', phone: '9898989898', footer: 'Thanks for visiting!' },
  lines: [
    { productId: 'coffee', name: 'Midnight roast', quantity: 3, price: 12737 },
    { productId: 'bread', name: 'Sesame loaf', quantity: 2, price: 6123 },
  ],
}

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const invoice = (page: Page) => page.locator('[data-print-invoice]')

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    let count = 0
    window.print = () => {
      const state = document.documentElement.dataset
      state.prints = String(++count)
      state.source = document.querySelector('[data-print-invoice]') ? 'invoice' : 'other'
    }
  })
  const ai = { ...defaultSettings.ai, enabled: true, model: 'default', catalog: 'info' }
  const general = { ...defaultSettings.general, businessName: 'Current café', phone: '1234567890' }
  const reads = new Map<string, unknown>([
    ['/api/intelligence', { state: 'starting', stale: true, intervalMs: 60_000 }],
    ['/api/menu', { revision: 0, products: catalog.map(item => ({ ...item, active: true })) }],
    ['/api/settings', { ...defaultSettings, ai, general }], ['/api/status', { assistant: true }],
  ])
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname
    expect(route.request().method(), 'Invoices must never write to ' + path).toBe('GET')
    expect(reads.has(path), path).toBe(true)
    return route.fulfill({ json: reads.get(path) })
  })
})

async function fromSales(page: Page, saved = sale) {
  await page.route('**/api/sales/today', route => {
    expect(route.request().method()).toBe('GET')
    return route.fulfill({ json: { day, sales: [saved], count: 1, total: saved.total } })
  })
  await page.goto('/')
  await openWorkspace(page, 'Sales')
  await page.getByRole('button', { name: /#0032/ }).click()
  await expect(page.getByRole('dialog')).toContainText('Demo receipt #0032')
  await button(page, 'View invoice').click()
  await expect(invoice(page)).toBeVisible()
}

async function checkSnapshot(page: Page) {
  const paper = invoice(page)
  for (const expected of [
    '0032', '13 Dec 2026', '2:47', 'IST', 'Takeaway', /cash/i,
    'Cedar Café', 'West Road', '9898989898', 'Thanks for visiting!',
    'Midnight roast', '₹127.37', '₹382.11', 'Sesame loaf', '₹61.23', '₹122.46', '₹504.57',
  ]) {
    await expect(paper).toContainText(expected)
  }
  await expect(paper).not.toContainText(/Current café|1234567890|Cappuccino|Sourdough Loaf/)
  await expect(page.locator('html')).not.toHaveAttribute('data-prints')
}

async function printInvoice(page: Page, count: number) {
  await button(page, 'Print invoice').click()
  await expect(page.locator('html')).toHaveAttribute('data-prints', String(count))
  await expect(page.locator('html')).toHaveAttribute('data-source', 'invoice')
}

test('a saved invoice can be printed twice and switched back to the receipt without another payment', async ({ page }) => {
  await fromSales(page)
  await checkSnapshot(page)
  await printInvoice(page, 1)
  await printInvoice(page, 2)
  await button(page, 'View receipt').click()
  await expect(invoice(page)).toBeHidden()
  await expect(page.getByRole('dialog')).toContainText('Demo receipt #0032')
  await expect(button(page, 'Print receipt')).toBeVisible()
  await button(page, 'Done').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByTestId('daily-total')).toHaveText('₹504.57')
  await expect(page.locator('html')).toHaveAttribute('data-prints', '2')
})

test('Ask AI opens the saved invoice on a narrow screen and waits for a print click', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  const prompt = 'Show the latest invoice'
  await page.route('**/api/assistant', route => {
    expect(route.request().method()).toBe('POST')
    expect(route.request().postDataJSON()).toEqual({ prompt })
    return route.fulfill({ json: { receipt: sale, invoice: true, day, total: sale.total, count: 1 } })
  })
  await page.goto('/')
  await button(page, 'Ask AI').click()
  await page.getByLabel('AI request').fill(prompt)
  await button(page, 'Ask').click()
  await checkSnapshot(page)
  const dialog = page.getByRole('dialog')
  const overflow = await dialog.evaluate(node => node.scrollWidth - node.clientWidth)
  expect(overflow).toBeLessThanOrEqual(1)
  await printInvoice(page, 1)
  await button(page, 'Done').click()
  await expect(dialog).toHaveCount(0)
})

test('legacy sales without receipt branding never inherit current contact details', async ({ page }) => {
  await fromSales(page, { ...sale, receiptInfo: undefined })
  await expect(invoice(page)).toContainText('Midnight roast')
  await expect(invoice(page)).toContainText('₹504.57')
  await expect(invoice(page)).not.toContainText(/Current café|1234567890|undefined|null/)
  await expect(invoice(page).locator('.invoice-details')).not.toContainText('Aurvenik')
  await expect(invoice(page).locator('footer')).toHaveText('Aurvenik by Auregrain')
  await printInvoice(page, 1)
})

test('print media isolates the complete invoice and lets all 100 lines flow across pages', async ({ page }) => {
  const lines = Array.from({ length: 100 }, (_, i) => ({
    ...sale.lines[0], productId: String(i), name: 'Frosted Danish ' + (i + 1),
  }))
  await fromSales(page, { ...sale, lines, total: 3821100 })
  await page.emulateMedia({ media: 'print' })
  await expect(page.locator('#root')).toBeHidden()
  await expect(page.getByRole('button')).toHaveCount(0)
  await expect(page.locator('[data-print-ticket]')).toBeHidden()
  await expect(page.locator('body')).toHaveCSS('overflow', 'visible')
  const dialog = page.getByRole('dialog')
  await expect(dialog).toHaveCSS('overflow', 'visible')
  await expect(dialog).toHaveCSS('position', 'static')
  const text = await invoice(page).innerText()
  expect(text).toMatch(/Thanks for visiting!\s*Aurvenik by Auregrain\s*$/)
  expect(text.match(/Frosted Danish \d+/g)).toHaveLength(100)
  for (const expected of ['Frosted Danish 100', '₹38,211', 'West Road', 'Thanks for visiting!']) {
    expect(text).toContain(expected)
  }
})

test('an unavailable wordmark allows an explicit print without changing the sale', async ({ page }) => {
  await page.route('**/brand.svg', route => route.abort())
  await fromSales(page)
  await button(page, 'Print invoice').click()
  await expect(page.getByRole('alert')).toContainText('logo could not load')
  await expect(page.locator('html')).not.toHaveAttribute('data-prints')
  await button(page, 'Print without logo').click()
  await expect(page.locator('html')).toHaveAttribute('data-prints', '1')
  await page.emulateMedia({ media: 'print' })
  await expect(invoice(page).locator('img')).toBeHidden()
  await expect(invoice(page)).toContainText('₹504.57')
})
