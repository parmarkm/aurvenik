import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'
import fastifyStatic from '@fastify/static'
import { expect, test, type Page } from '@playwright/test'
import { buildSignedInApp as buildApp } from './fixture-app'
import { openStore } from '../server/store'
import { button } from './batch-fixture'

type Store = Awaited<ReturnType<typeof openStore>>

async function prepare(store: Store) {
  const base = { menuRevision: 0, productId: 'bread' }
  await store.recipes.save({ ...base, operationId: randomUUID(), revision: 1, change: { action: 'yield', units: 10 } })
  await store.recipes.save({ ...base, operationId: randomUUID(), revision: 2, change: {
    action: 'packaging', packaging: [{ name: 'Bread bag', units: 1 }],
  } })
  const plan = await store.batches.save({
    ...base, operationId: randomUUID(), recipeRevision: 3, quantity: 10, manufactured: '2026-12-13', days: 7,
  })
  for (const { name, grams } of plan.ingredients) {
    await store.materials.receive({ operationId: randomUUID(), kind: 'ingredient', name, quantity: grams }, 'chef')
  }
  await store.materials.receive({ operationId: randomUUID(), kind: 'packaging', name: 'Bread bag', quantity: 9 }, 'chef')
}

async function ask(page: Page, text: string) {
  await button(page, 'Ask AI').click()
  await page.getByLabel('AI request').fill(text)
  await button(page, 'Ask').click()
}

async function produce(page: Page, store: Store) {
  await ask(page, 'Start batch #1, ready 2026-12-13 16:30 IST')
  const start = button(page, 'Start production')
  await expect(page.getByLabel('Reason for proceeding')).toBeVisible()
  await expect(start).toBeDisabled()
  await page.getByLabel('Units to start').fill('8')
  await expect(start).toBeEnabled()
  expect((await store.inventory.read()).movements.filter(row => row.type === 'use')).toHaveLength(0)
  await start.click()
  await expect(page.getByLabel('Actual units produced')).toHaveValue('8')
  await button(page, 'Confirm output').click()
  await expect(page.getByRole('dialog')).toContainText('8 produced in the bakery')
  await button(page, 'Done').click()
  const view = await store.inventory.read()
  expect(view.movements.filter(row => row.type === 'use')).toHaveLength(5)
  expect(view.balances.find(row => row.name === 'Wheat flour')).toMatchObject({ available: 100, used: 400 })
}

async function disposal(page: Page, store: Store) {
  await ask(page, 'Dispose 1 unit of Bread bag because torn')
  await expect(page.getByLabel('Reason', { exact: true })).toHaveValue('torn')
  expect((await store.inventory.read()).reviews).toHaveLength(0)
  await button(page, 'Confirm disposal report').click()
  await expect(button(page, 'Approve')).toBeVisible()
  const view = await store.inventory.read()
  expect(view.balances.find(row => row.name === 'Bread bag')).toMatchObject({ pending: 1, onHand: 1, available: 0 })
  await ask(page, 'Approve packaging Bread bag')
  await expect(button(page, 'Confirm approval')).toBeVisible()
  expect((await store.inventory.read()).reviews[0].status).toEqual('pending')
  await button(page, 'Confirm approval').click()
  await expect(button(page, 'Approve')).toHaveCount(0)
  const saved = await store.inventory.read()
  expect(saved.balances.find(row => row.name === 'Bread bag')).toMatchObject({ pending: 0, onHand: 0, disposed: 1 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375)
}

test('review a smaller batch, deduct once and quarantine damaged packaging until approval', async ({ page }) => {
  test.setTimeout(60_000)
  await page.setViewportSize({ width: 375, height: 740 })
  const store = await openStore(undefined, () => new Date('2026-12-13T09:00:00Z'))
  const app = buildApp(store, { baseUrl: 'http://127.0.0.1:4000', model: 'default' })
  try {
    await prepare(store)
    await app.register(fastifyStatic, { root: resolve('dist') })
    await page.goto(await app.listen({ host: '127.0.0.1', port: 0 }))
    await produce(page, store)
    await disposal(page, store)
  } finally { await page.goto('about:blank'); await app.close(); await store.close() }
})

async function reviewDirectOutput(page: Page) {
  await ask(page, 'Record 10 units completed for batch 1')
  const quantity = page.getByLabel('Actual units produced')
  const reason = page.getByLabel('Reason for proceeding')
  await expect(quantity).toHaveValue('10')
  await expect(reason).toBeVisible()
  await expect(button(page, 'Confirm output')).toBeDisabled()
  await reason.fill('A stock recount is underway')
  await quantity.fill('9')
  await expect(reason).toHaveCount(0)
  await expect(button(page, 'Confirm output')).toBeEnabled()
  await button(page, 'Done').click()
  await button(page, 'View Plan #0001').click()
  await button(page, 'Record output').click()
  await expect(quantity).toHaveValue('10')
  await expect(reason).toHaveValue('')
  await reason.fill('One bag came from a delivery awaiting entry')
}

test('a direct-output prompt and the manual form require the same shortage review', async ({ page }) => {
  test.setTimeout(60_000)
  const store = await openStore(undefined, () => new Date('2026-12-13T09:00:00Z'))
  const app = buildApp(store, { baseUrl: 'http://127.0.0.1:4000', model: 'default' })
  try {
    await prepare(store)
    await app.register(fastifyStatic, { root: resolve('dist') })
    await page.goto(await app.listen({ host: '127.0.0.1', port: 0 }))
    await reviewDirectOutput(page)
    expect((await store.inventory.read()).movements.some(row => row.type === 'use')).toBe(false)
    await button(page, 'Confirm output').click()
    await expect(page.getByRole('dialog')).toContainText('10 produced in the bakery')
    const view = await store.inventory.read()
    expect(view.balances.find(row => row.name === 'Bread bag')).toMatchObject({ available: -1, used: 10 })
    expect(view.movements.filter(row => row.type === 'use' && row.name === 'Bread bag')).toMatchObject([
      { batch: 1, quantity: -10, reason: 'One bag came from a delivery awaiting entry' },
    ])
  } finally { await page.goto('about:blank'); await app.close(); await store.close() }
})
