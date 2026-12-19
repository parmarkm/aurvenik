import { openWorkspace } from './workspace'
import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'
import fastifyStatic from '@fastify/static'
import { expect, test, type Page } from '@playwright/test'
import { buildSignedInApp as buildApp } from './fixture-app'
import { openStore } from '../server/store'
import { button } from './batch-fixture'

type Store = Awaited<ReturnType<typeof openStore>>

async function planTwoRuns(store: Store) {
  await store.recipes.save({
    operationId: randomUUID(), menuRevision: 0, productId: 'bread', revision: 1, change: { action: 'yield', units: 8 },
  })
  const plan = await store.batches.save({
    operationId: randomUUID(), menuRevision: 0, productId: 'bread', recipeRevision: 2,
    quantity: 16, manufactured: '2026-12-13', days: 7,
  })
  expect(plan).toMatchObject({ yieldUnits: 8, recipeRuns: 2 })
}

async function retryDelivery(page: Page, store: Store) {
  await button(page, 'Ask AI').click()
  await page.getByLabel('AI request').fill('Receive 500 g of Wheat flour')
  await button(page, 'Ask').click()
  await expect(page.getByLabel('Material name')).toHaveValue('Wheat flour')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375)
  expect(await store.materials.totals()).toEqual([])
  await page.route('**/api/materials/receipts', async route => {
    expect((await route.fetch()).ok()).toBe(true)
    await route.abort()
  }, { times: 1 })
  await button(page, 'Confirm receipt').click()
  await expect(button(page, 'Retry receipt')).toBeVisible()
  await page.reload()
  await openWorkspace(page, 'Inventory management')
  await button(page, 'Retry receipt').click()
  await expect(page.getByText('Wheat flour receipt recorded.')).toBeVisible()
  expect(await store.materials.totals()).toMatchObject([{ quantity: 500 }])
}

test('a prompt receipt recovers after reload and the batch shows the ingredient gap', async ({ page }) => {
  test.setTimeout(60_000)
  await page.setViewportSize({ width: 375, height: 740 })
  const clock = () => new Date('2026-12-13T09:00:00Z')
  const store = await openStore(undefined, clock)
  const app = buildApp(store, { baseUrl: 'http://127.0.0.1:4000', model: 'default' })
  try {
    await planTwoRuns(store)
    await app.register(fastifyStatic, { root: resolve('dist') })
    await page.goto(await app.listen({ host: '127.0.0.1', port: 0 }))
    await retryDelivery(page, store)
    await openWorkspace(page, 'Batches')
    await button(page, 'View Plan #0001').click()
    await page.getByText('Compare ingredient receipts').click()
    await expect(page.getByText(/1,000 g required.*500 g received.*500 g below requirement/)).toBeVisible()
  } finally { await app.close(); await store.close() }
})
