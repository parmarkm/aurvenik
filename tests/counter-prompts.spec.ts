import { stockCoffee } from './cleared-sale'
import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'
import fastifyStatic from '@fastify/static'
import { expect, test, type Page } from '@playwright/test'
import { buildSignedInApp as buildApp } from './fixture-app'
import { openBakeryFixture } from './bakery-store'
import { button } from './batch-fixture'

type Store = Awaited<ReturnType<typeof openBakeryFixture>>

async function counter(page: Page, run: (store: Store) => Promise<void>, prepare?: (store: Store) => Promise<void>) {
  const store = await openBakeryFixture(undefined, () => new Date('2026-12-13T09:00:00Z'))
  const app = buildApp(store, { baseUrl: 'http://127.0.0.1:4000', model: 'default' })
  try {
    await prepare?.(store)
    await app.register(fastifyStatic, { root: resolve('dist') })
    await page.goto(await app.listen({ host: '127.0.0.1', port: 0 }))
    await run(store)
  } finally { await page.goto('about:blank'); await app.close(); await store.close() }
}

async function ask(page: Page, text: string) {
  await button(page, 'Ask AI').click()
  await page.getByLabel('AI request').fill(text)
  await button(page, 'Ask').click()
}

async function produce(store: Store) {
  for (const days of [3, 5]) {
    const { number } = await store.batches.save({
      operationId: randomUUID(), productId: 'bread', menuRevision: 0, recipeRevision: 1,
      quantity: 1, manufactured: '2026-12-13', days,
    })
    await store.batches.complete(number, 1)
    await store.batches.dispatch(number, { operationId: randomUUID(), quantity: 1 })
    await store.batches.receive(number, { operationId: randomUUID(), quantity: 1 })
  }
}

test('a reviewed batch scan reserves the exact batch and clearing releases it', async ({ page }) => {
  test.setTimeout(60000)
  await counter(page, async store => {
    await ask(page, 'Add barcode P000002')
    const preview = page.getByRole('region', { name: 'Proposed order' })
    await expect(preview).toContainText('P000002')
    expect((await store.stock.read()).bread.outlet).toBe(2)
    await button(page, 'Apply to order').click()
    await expect(page.getByRole('complementary')).toContainText('P000002 × 1')
    expect((await store.stock.read()).bread.batches).toMatchObject([{ outlet: 1 }, { outlet: 0 }])
    await page.getByLabel('Order instructions').fill('Scan P000002')
    await button(page, 'Review order').click()
    await button(page, 'Apply to order').click()
    await expect(page.getByRole('alert')).toContainText('no available outlet units')
    await ask(page, 'Clear current order')
    await expect(page.getByRole('dialog', { name: 'Clear this order?' })).toBeVisible()
    expect((await store.stock.read()).bread.outlet).toBe(1)
    await button(page, 'Clear order').click()
    await expect(page.getByRole('complementary')).toContainText('Your order is empty')
    expect((await store.stock.read()).bread.outlet).toBe(2)
  }, produce)
})

test('a cash review requires separate price checks and manual confirmation', async ({ page }) => {
  test.setTimeout(60000)
  await page.setViewportSize({ width: 360, height: 720 })
  await counter(page, async store => {
    await stockCoffee(store, 1)
    await button(page, 'Add Cappuccino').click()
    await ask(page, 'Show current order')
    await expect(page.getByRole('dialog', { name: 'Current order' })).toContainText('₹120')
    await button(page, 'Done').click()
    await ask(page, 'Review cash checkout')
    await expect(page.getByRole('dialog', { name: 'Review cash checkout' })).toContainText('1 × Cappuccino')
    await button(page, 'Charge').click()
    await expect(button(page, 'Confirm cash')).toBeEnabled()
    expect((await store.today()).count).toBe(0)
    await button(page, 'Confirm cash').click()
    await expect(page.getByRole('dialog', { name: 'Payment complete' })).toBeVisible()
    expect((await store.today()).count).toBe(1)
  })
})

test('putting a resumed order back retains the original saved basket after review', async ({ page }) => {
  test.setTimeout(60000)
  await counter(page, async store => {
    await ask(page, 'Show held orders')
    await button(page, 'Resume Table 4').click()
    await button(page, 'Resume order').click()
    await button(page, 'Add Cappuccino').click()
    await expect(page.getByRole('complementary')).toContainText('₹240')
    await ask(page, 'Put back resumed order')
    await expect(page.getByRole('dialog')).toContainText('Table 4')
    await button(page, 'Return original').click()
    await expect(page.getByRole('complementary')).toContainText('Your order is empty')
    expect(await store.holds.list()).toMatchObject([{ label: 'Table 4', items: [{ productId: 'coffee', quantity: 1 }] }])
  }, async store => {
    await store.holds.hold({
      operationId: randomUUID(), service: 'Dine in', label: 'Table 4', menuRevision: 0, items: [{ productId: 'coffee', quantity: 1 }],
    })
  })
})
