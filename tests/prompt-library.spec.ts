import { expect, test, type Page } from '@playwright/test'
import { button } from './batch-fixture'
import { defaultSettings } from '../shared/settings'
import { openWorkspace } from './workspace'

async function signedInCashier(page: Page) {
  const ai = { ...defaultSettings.ai, enabled: true, model: 'default', catalog: 'info' }
  await page.route('**/staff/session', route => route.fulfill({
    json: { required: true, user: { username: 'counter', role: 'cashier' } },
  }))
  await page.route('**/api/settings', route => route.fulfill({ json: { ...defaultSettings, ai } }))
  await page.route('**/api/status', route => route.fulfill({ json: { assistant: true } }))
}

test('cashier can preview prompts by workspace without asking or seeing admin actions', async ({ page }) => {
  await signedInCashier(page)
  await page.setViewportSize({ width: 320, height: 640 })
  await page.goto('/')
  await button(page, 'Ask AI').click()
  await page.getByText('Browse prompts by workspace').click()
  const group = page.getByLabel('Prompt workspace')
  await expect(group.locator('option')).toHaveText(['Counter', 'Dashboard', 'Production', 'Transfers', 'Waste', 'Night close', 'Insights'])
  await group.selectOption('Insights')
  await expect(page.getByRole('button', { name: /Summarize staff/ })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /Summarize sales/ })).toBeVisible()
  await group.selectOption('Production')
  await expect(page.getByRole('button', { name: /Show batch plan #1/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /Plan 10 tart packets/ })).toHaveCount(0)
  await group.selectOption('Transfers')
  await expect(page.getByRole('button', { name: /Print batch label #1/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /Dispatch pieces/ })).toHaveCount(0)
  await group.selectOption('Waste')
  await expect(page.getByText(/Approve waste report/)).toHaveCount(0)
  await page.getByRole('button', { name: /Report 1 unit as outlet waste from batch 1\s*Review$/ }).click()
  await expect(page.getByLabel('AI request')).toHaveValue('Report 1 unit as outlet waste from batch 1')
  await expect(page.getByLabel('AI request')).toBeFocused()
  expect(await page.getByRole('dialog').evaluate(node => node.scrollWidth <= node.clientWidth)).toBeTruthy()
})

test('inventory staff can start a material receipt by hand or local prompt with AI disabled', async ({ page }) => {
  await page.goto('/')
  await openWorkspace(page, 'Inventory management')
  await expect(page.getByRole('heading', { name: 'Inventory management' })).toBeVisible()
  await expect(button(page, 'Receive resale product')).toHaveCount(0)
  await button(page, 'Receive materials').click()
  await expect(page.getByLabel('Material type')).toHaveValue('ingredient')
  await button(page, 'Cancel').click()
  await button(page, 'Inventory prompt').click()
  await page.getByLabel('Inventory instructions').fill('Receive materials')
  await button(page, 'Review request').click()
  await expect(page.getByRole('dialog', { name: 'Receive materials' })).toBeVisible()
  await button(page, 'Cancel').click()
  await page.getByLabel('Inventory instructions').fill('Receive 500 g of Wheat flour')
  await button(page, 'Review request').click()
  await expect(page.getByLabel('Material name')).toHaveValue('Wheat flour')
  await expect(page.getByLabel('Quantity (g)')).toHaveValue('500')
  await expect(button(page, 'Confirm receipt')).toBeEnabled()
})
