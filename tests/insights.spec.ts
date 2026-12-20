import { expect, test, type Locator } from '@playwright/test'
import { button } from './batch-fixture'

async function followPages(input: Locator, report: Locator) {
  await input.fill('Next page')
  await input.press('Enter')
  await expect(report.getByRole('button', { name: 'First page' })).toBeVisible()
  await input.fill('Previous page')
  await input.press('Enter')
  await expect(report).toContainText('Cappuccino')
}

test('Ask AI follows a local summary with the underlying rows, even without a model', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.route('**/api/status', route => route.fulfill({ json: { assistant: false } }))
  await page.goto('/')
  await button(page, 'Ask AI').click()
  const input = page.getByLabel('AI request')
  const report = page.getByRole('region', { name: 'Report' })
  await input.fill('Summarize menu')
  await input.press('Enter')
  await expect(report).toContainText('active products')
  await expect(report.getByRole('listitem')).toHaveCount(0)
  await input.fill('Show details')
  await input.press('Enter')
  await expect(report.getByRole('listitem')).toHaveCount(8)
  await expect(report).toContainText('Cappuccino')
  await expect(report.getByRole('button', { name: /More · 8 of/ })).toBeVisible()
  await followPages(input, report)
  await report.getByRole('button', { name: 'Summary' }).click()
  await expect(report.getByRole('button', { name: 'Show details' })).toBeVisible()
  expect(await page.getByRole('dialog').evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true)
  await button(page, 'Close').click()
  await button(page, 'Ask AI').click()
  await expect(page.getByLabel('AI request')).toHaveValue('')
  await expect(report).toHaveCount(0)
})
