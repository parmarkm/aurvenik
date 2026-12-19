import { openWorkspace } from './workspace'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { nuArkBranding } from '../shared/branding'
import { catalog } from '../shared/catalog'
import type { Sale } from '../shared/contracts'
import { defaultSettings, type ReceiptInfo, type Settings } from '../shared/settings'

const credit = 'Aurvenik by Auregrain'
const merchant = {
  businessName: 'Cedar Café', address: 'West Road', phone: '9898989898', footer: 'Thanks for visiting!',
}
const settings: Settings = {
  ...defaultSettings,
  general: { ...defaultSettings.general, businessName: merchant.businessName, address: merchant.address, phone: merchant.phone },
  receipt: { footer: merchant.footer, showContact: true },
}
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

async function counter(page: Page, preferences: Settings, receiptInfo?: ReceiptInfo) {
  const sale: Sale = {
    operationId: 'c32258e3-09b3-4a65-bb32-490d685f67f1', number: 32, receiptInfo,
    service: 'Dine in', total: 24000, createdAt: '2026-12-13T03:30:00Z',
    lines: [{ productId: 'coffee', name: 'Cappuccino', quantity: 2, price: 12000 }],
  }
  const reads = new Map<string, unknown>([
    ['/api/company', null],
    ['/api/intelligence', { state: 'starting', stale: true, intervalMs: 60_000 }],
    ['/api/settings', preferences],
    ['/api/menu', { revision: 0, products: catalog.map(item => ({ ...item, active: true })) }],
    ['/api/sales/today', { day: '2026-12-13', total: sale.total, count: 1, sales: [sale] }],
  ])
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname
    expect(route.request().method(), path).toBe('GET')
    expect(reads.has(path), path).toBe(true)
    return route.fulfill({ json: reads.get(path) })
  })
  await page.goto('/')
}

async function checkCredit(receipt: Locator) {
  const line = receipt.getByText(credit, { exact: true })
  await expect(line).toHaveCount(1)
  await expect(line).toBeVisible()
  await expect(line).toHaveCSS('text-align', 'center')
  const fontSize = (element: Element) => parseFloat(getComputedStyle(element).fontSize)
  expect(await line.evaluate(fontSize)).toBeLessThan(await receipt.evaluate(fontSize))
  await expect(receipt.getByRole('heading', { name: 'Aurvenik', exact: true })).toHaveCount(0)
  const text = (await receipt.innerText()).replace(/\s+/g, ' ').trim()
  expect(text.match(/\bAurvenik\b/g)).toHaveLength(1)
  expect(text.endsWith(credit)).toBe(true)
}

async function checkMerchant(receipt: Locator) {
  for (const value of Object.values(merchant)) await expect(receipt).toContainText(value)
  await checkCredit(receipt)
}

test('the Nu\'Ark receipt preview keeps the logo and places the only app credit below the merchant footer', async ({ page }) => {
  await counter(page, { ...settings, general: { ...settings.general, businessName: 'Aurvenik' } })
  await openWorkspace(page, 'Settings')
  await button(page, 'Branding').click()
  await button(page, "Use Nu'Ark preset").click()
  await button(page, 'Receipt').click()
  const preview = page.getByLabel('Receipt preview')
  await expect(preview.locator('img')).toHaveAttribute('src', '/branding/nuark.png')
  await expect(preview).toContainText(merchant.footer)
  await checkCredit(preview)
})

test('the Receipts preview keeps merchant details and the credit with or without a footer', async ({ page }) => {
  await counter(page, settings)
  await openWorkspace(page, 'Settings')
  await button(page, 'Receipts').click()
  const preview = page.locator('.example-bill .receipt')
  await checkMerchant(preview)
  await page.getByLabel('Receipt footer').fill('')
  await expect(preview).not.toContainText(merchant.footer)
  await checkCredit(preview)
})

async function printedReceipt(page: Page, preferences: Settings, info?: ReceiptInfo) {
  await counter(page, preferences, info)
  await openWorkspace(page, 'Sales')
  await page.getByRole('button', { name: /#0032/ }).click()
  const receipt = page.locator('[data-print-ticket]')
  await expect(receipt).toContainText('Demo receipt #0032')
  await page.emulateMedia({ media: 'print' })
  await expect(page.locator('#root')).toBeHidden()
  await expect(receipt).toContainText('Paid in cash')
  return receipt
}

test('thermal printing retains the original merchant, contacts, logo and footer before the credit', async ({ page }) => {
  const receipt = await printedReceipt(page, defaultSettings, { ...merchant, branding: nuArkBranding })
  await expect(receipt.locator('img')).toHaveAttribute('src', '/branding/nuark.png')
  await checkMerchant(receipt)
})

test('a sale predating receipt settings prints one credit without borrowing current business details', async ({ page }) => {
  const receipt = await printedReceipt(page, settings)
  for (const value of Object.values(merchant)) await expect(receipt).not.toContainText(value)
  await checkCredit(receipt)
})

test('a legacy default name is suppressed without losing the saved contacts and message', async ({ page }) => {
  const receipt = await printedReceipt(page, settings, { ...merchant, businessName: 'Aurvenik' })
  await expect(receipt).not.toContainText(merchant.businessName)
  for (const value of [merchant.address, merchant.phone, merchant.footer]) await expect(receipt).toContainText(value)
  await checkCredit(receipt)
})
