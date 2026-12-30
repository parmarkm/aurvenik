import { resolve } from 'node:path'
import fastifyStatic from '@fastify/static'
import { expect, test, type Page } from '@playwright/test'
import { buildApp } from '../server/app'
import { openStore } from '../server/store'
import { button } from './batch-fixture'
import { ask, createOwner } from './practice-day/setup'

async function ensureNoStock(page: Page) {
  await button(page, 'Add Cappuccino').click()
  await page.getByRole('button', { name: /^Charge/ }).click()
  await expect(page.getByRole('dialog', { name: 'Payment paused' })).toContainText('Cappuccino · Insufficient stock')
  await expect(page.getByRole('dialog')).not.toContainText('Coffee beans')
  await expect(button(page, 'Confirm cash')).toHaveCount(0)
  await button(page, 'Back to basket').click()
}

async function receive(page: Page) {
  for (const [name, quantity] of [['Coffee beans', 100], ['Milk', 500]]) {
    await ask(page, 'Receive ' + quantity + ' g of ' + name)
    await button(page, 'Confirm receipt').click()
    await expect(page.getByText(name + ' receipt recorded.')).toBeVisible()
  }
}

async function charge(page: Page) {
  await button(page, 'Point of sale').click()
  await button(page, 'Increase Cappuccino').click()
  await page.getByRole('button', { name: /^Charge/ }).click()
  await page.route('**/api/checkout', async route => {
    expect((await route.fetch()).ok()).toBeTruthy()
    await route.abort()
  }, { times: 1 })
  await button(page, 'Confirm cash').click()
  await button(page, 'Retry checkout').click()
  await expect(page.getByRole('dialog')).toContainText('₹240')
  await button(page, 'New order').click()
}

async function trace(page: Page) {
  await ask(page, 'Show stock of Coffee beans')
  await expect(page.getByText('64 g available', { exact: true })).toBeVisible()
  const summary = page.getByLabel('Material trace')
  await expect(summary).toContainText('Cappuccino · v1 · 2 sold')
  await expect(summary).toContainText('36 g used')
  await expect(page.getByText(/Receipt #0001 · 2 × Cappuccino/)).toBeVisible()
}

async function issue(page: Page) {
  await page.setViewportSize({ width: 375, height: 740 })
  await button(page, 'Issue stock').click()
  await page.getByLabel('Issue quantity (g)').fill('5')
  await button(page, 'Cancel').click()
  await ask(page, 'Issue 5 g of Coffee beans because grinder calibration')
  await expect(page.getByLabel('Issue quantity (g)')).toHaveValue('5')
  await expect(page.getByLabel('Reason for issue')).toHaveValue('grinder calibration')
  await page.route('**/api/materials/issues', async route => {
    expect((await route.fetch()).ok()).toBeTruthy()
    await route.abort()
  }, { times: 1 })
  await button(page, 'Confirm issue').click()
  await button(page, 'Retry issue').click()
  await expect(page.getByText('59 g available', { exact: true })).toBeVisible()
  await expect(page.getByText('Stock issued')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375)
}

test('owner receives materials, charges two drinks and traces recipe and other use exactly once', async ({ page }) => {
  const store = await openStore(undefined, undefined, true)
  const app = buildApp(store, { baseUrl: 'http://127.0.0.1:1', model: 'default' })
  try {
    await app.register(fastifyStatic, { root: resolve('dist') })
    await page.goto(await app.listen({ host: '127.0.0.1', port: 0 }))
    await createOwner(page)
    await ask(page, 'Prepare Cappuccino for sale approval.')
    await page.getByRole('checkbox', { name: 'None required' }).check()
    await button(page, 'Confirm approval').click()
    await button(page, 'Done').click()
    await button(page, 'Point of sale').click()
    await ensureNoStock(page)
    await receive(page)
    await charge(page)
    await trace(page)
    await issue(page)
    expect((await store.today()).count).toBe(1)
    expect((await store.inventory.read()).balances).toMatchObject([
      { name: 'Coffee beans', available: 59 }, { name: 'Milk', available: 260 },
    ])
    const { events } = await store.activity.read({ search: 'grinder calibration' })
    expect(events).toMatchObject([{ actor: 'owner', action: 'Stock issued' }])
  } finally {
    await app.close()
    await store.close()
  }
})
