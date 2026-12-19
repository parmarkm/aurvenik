import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'
import fastifyStatic from '@fastify/static'
import { expect, test, type Page } from '@playwright/test'
import { buildSignedInApp as buildApp } from './fixture-app'
import { openBakeryFixture } from './bakery-store'
import { button } from './batch-fixture'
import { openWorkspace } from './workspace'

async function prepare(store: Awaited<ReturnType<typeof openBakeryFixture>>) {
  const batch = await store.batches.save({
    productId: 'bread', operationId: randomUUID(), menuRevision: 0, recipeRevision: 1,
    quantity: 10, days: 7, manufactured: '2026-12-13',
  })
  await store.batches.complete(batch.number, 10)
}

async function checkPrompt(page: Page) {
  await button(page, 'Ask AI').click()
  await page.getByLabel('AI request').fill('Show stock in transit')
  await button(page, 'Ask').click()
  await expect(button(page, 'In transit')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('article')).toHaveCount(0)
}

async function move(page: Page, url: string, action: string) {
  const response = await page.request.put(url + '/api/batches/1/' + action, {
    data: { operationId: randomUUID(), quantity: 7 },
  })
  expect(response.ok(), await response.text()).toBeTruthy()
}

async function checkTransfers(page: Page, url: string) {
  await move(page, url, 'dispatches')
  const row = page.getByRole('article', { name: /Sourdough Loaf/ })
  await expect(row).toContainText('7')
  await move(page, url, 'receipts')
  await expect(row).toHaveCount(0)
  await button(page, 'All batches').click()
  await expect(row).toContainText('3')
  return row
}

test('the dashboard updates after another terminal dispatches and receives stock', async ({ page }) => {
  test.setTimeout(60000)
  const store = await openBakeryFixture(undefined, () => new Date('2026-12-13T09:00:00Z'))
  const app = buildApp(store, { baseUrl: 'http://127.0.0.1:4000', model: 'default' })
  try {
    await prepare(store)
    await app.register(fastifyStatic, { root: resolve('dist') })
    const url = await app.listen({ host: '127.0.0.1', port: 0 })
    await page.goto(url)
    await button(page, 'Add Cappuccino').click()
    await checkPrompt(page)
    const row = await checkTransfers(page, url)
    await page.setViewportSize({ width: 360, height: 740 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toEqual(360)
    await button(page, 'Point of sale').click()
    await expect(page.getByRole('button', { name: /View order/ })).toContainText('₹120')
    await openWorkspace(page, 'Dashboard')
    await expect(row).toBeVisible()
  } finally { await page.goto('about:blank'); await app.close(); await store.close() }
})
