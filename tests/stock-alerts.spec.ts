import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'
import fastifyStatic from '@fastify/static'
import { expect, test, type Page } from '@playwright/test'
import { openStore } from '../server/store'
import { buildSignedInApp } from './fixture-app'
import { button } from './batch-fixture'
import { ask } from './practice-day/setup'
import { openWorkspace } from './workspace'

const day = '2026-12-18'
const supplier = 'City Mill'
const click = (page: Page, name: string) => button(page, name).click({ timeout: 8000 })
const flour = (page: Page) => button(page, 'Forecast for Wheat flour')

async function prepare(store: Awaited<ReturnType<typeof openStore>>) {
  const { code } = (await store.materialCatalog.read()).find(item => item.name === 'Wheat flour')!
  await store.procurement.save({
    operationId: randomUUID(), action: 'supplier', supplier, active: true, leadDays: 2, creditDays: 30, creditLimit: 50000,
  }, 'owner')
  await store.materialBills.receive({
    operationId: randomUUID(), supplier, invoiceDate: day, invoiceNumber: 'CM-1',
    lines: [{ code, quantity: 300, amount: 3000, tax: 0 }],
  }, 'chef')
  const { revision } = (await store.materialBook()).view
  await store.materialIssues.save({
    operationId: randomUUID(), revision, kind: 'ingredient', name: 'Wheat flour', quantity: 100, reason: 'Pastry trial',
  }, 'chef')
}

async function calendar(page: Page) {
  await ask(page, 'Open festival calendar')
  await click(page, 'Add period')
  await click(page, 'Cancel')
  await click(page, 'Done')
  await ask(page, 'Add festival Winter fair from 2026-12-21')
  await expect(page.getByLabel('Period name')).toHaveValue('Winter fair')
  await expect(page.getByLabel('First day')).toHaveValue('2026-12-21')
  await page.getByLabel('Period name').fill('Winter market')
  await click(page, 'Add to calendar')
  await click(page, 'Review calendar')
  await click(page, 'Save calendar')
  await expect(page.getByRole('dialog')).toBeHidden()
}

async function settings(page: Page) {
  await ask(page, 'When will Wheat flour run out?')
  await expect(flour(page)).toHaveAttribute('aria-expanded', 'true')
  await expect(page.getByText('Winter market', { exact: true })).toBeVisible()
  await expect(page.getByText(/Credit option · 30 days credit/)).toBeVisible()
  await click(page, 'Edit material')
  await page.getByText('Purchase planning', { exact: true }).click()
  await page.locator('[name=shelfLifeDays]').fill('5')
  await click(page, 'Confirm changes')
  await click(page, 'Stock forecast')
  await expect(flour(page)).toContainText('400 g')
  await expect(page.getByText(/5 days shelf life set/)).toBeVisible()
}

async function buying(page: Page) {
  await ask(page, 'Draft indent from forecast')
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByLabel('Quantity 1', { exact: true })).toHaveValue('400')
  await click(page, 'Review indent')
  await expect(dialog).toContainText('Stock forecast')
  await click(page, 'Confirm indent')
  await click(page, 'Close')
  await ask(page, 'Show forecast for Wheat flour')
  await expect(flour(page)).toContainText('Follow up')
  await expect(button(page, 'Draft indent')).toHaveCount(0)
}

test('an alert and a prompt use the same stock, calendar, credit and reviewed indent', async ({ page }) => {
  test.setTimeout(60_000)
  const clock = () => new Date(day + 'T09:00:00Z')
  await page.clock.setFixedTime(clock())
  const store = await openStore(undefined, clock)
  const app = buildSignedInApp(store, { baseUrl: 'http://127.0.0.1:1', model: 'default' })
  try {
    await prepare(store)
    await app.register(fastifyStatic, { root: resolve('dist') })
    await page.goto(await app.listen({ host: '127.0.0.1', port: 0 }))
    await openWorkspace(page, 'Dashboard')
    await page.getByRole('button', { name: /^Stock alerts \(/ }).click()
    await expect(flour(page)).toContainText('700 g')
    await calendar(page)
    await settings(page)
    await page.setViewportSize({ width: 360, height: 740 })
    expect(await page.locator('.workspace-scroll').evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true)
    expect(await store.procurement.read()).toHaveLength(1)
    await buying(page)
    expect(await store.procurement.read()).toHaveLength(2)
    expect((await store.materialBook()).view.balances[0].available).toBe(200)
  } finally { await page.goto('about:blank'); await app.close(); await store.close() }
})
