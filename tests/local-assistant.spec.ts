import { expect, test } from '@playwright/test'
import { button } from './batch-fixture'
import { ask } from './practice-day/setup'

test('a model-free counter delivers local requests to the real editors', async ({ page }) => {
  await page.goto('/')
  expect((await page.evaluate(async () => (await fetch('/api/status')).json())).assistant).toBe(false)
  await ask(page, 'Show current order')
  await expect(page.getByRole('dialog', { name: 'Current order' })).toBeVisible()
  await button(page, 'Close').click()
  await ask(page, 'Show archived menu items')
  await expect(button(page, 'Archived')).toHaveAttribute('aria-pressed', 'true')
  await ask(page, 'Show recipe for Sourdough Loaf')
  await expect(page.getByRole('region', { name: 'Sourdough Loaf ingredients' })).toContainText('Wheat flour')
  await ask(page, 'Show held orders')
  await expect(page.getByRole('dialog', { name: 'Held orders' })).toBeVisible()
})

test('the global command opens an editable receipt with the model off and does not post it', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 })
  const writes: string[] = []
  page.on('request', request => {
    if (request.method() === 'PUT') writes.push(request.url())
  })
  await page.goto('/')
  await ask(page, 'Receive 500 g of Wheat flour')
  await expect(page.getByLabel('Material name')).toHaveValue('Wheat flour')
  await expect(page.getByLabel('Quantity (g)')).toHaveValue('500')
  await page.getByLabel('Quantity (g)').fill('425')
  await button(page, 'Cancel').click()
  expect(writes.filter(path => path.includes('/materials/'))).toEqual([])
})

test('a local recipe proposal reaches review through the assistant API without a model', async ({ page }) => {
  await page.goto('/')
  expect((await page.evaluate(async () => (await fetch('/api/status')).json())).assistant).toBe(false)
  const proposal = page.waitForResponse(response => response.url().endsWith('/api/assistant/recipe'))
  await ask(page, 'Set recipe yield for Sourdough Loaf to 10 units')
  expect((await proposal).ok()).toBe(true)
  await expect(page.getByLabel('Finished units per recipe')).toHaveValue('10')
  await button(page, 'Review recipe').click()
  await expect(page.getByRole('dialog')).toContainText('10 finished units')
})
