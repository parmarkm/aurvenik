import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'
import fastifyStatic from '@fastify/static'
import { expect, test, type Page } from '@playwright/test'
import { buildSignedInApp as buildApp } from './fixture-app'
import { openStore } from '../server/store'
import { button } from './batch-fixture'
import { ask } from './practice-day/setup'
import { openWorkspace } from './workspace'

type Store = Awaited<ReturnType<typeof openStore>>
const field = (page: Page, name: string) => page.getByRole('dialog').getByLabel(name, { exact: true })
const fits = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)

async function create(page: Page, store: Store) {
  await openWorkspace(page, 'Inventory management')
  await button(page, 'Add material').click()
  await field(page, 'Material name').fill('NuArk blend')
  await field(page, 'Category').fill('Coffee')
  await field(page, 'Supplier GTIN').fill('4006381333931')
  await field(page, 'Reorder level (g)').fill('100')
  await expect(field(page, 'Item code')).toHaveValue('')
  expect((await store.materialCatalog.read()).some(item => item.name === 'NuArk blend')).toBe(false)
  await page.route('**/api/materials/catalog', async route => {
    expect((await route.fetch()).ok()).toBe(true)
    await route.abort()
  }, { times: 1 })
  await button(page, 'Confirm material').click()
  await expect(button(page, 'Retry save')).toBeVisible()
  await page.reload()
  await openWorkspace(page, 'Inventory management')
  await button(page, 'Retry save').click()
  await expect(page.getByRole('heading', { name: 'NuArk blend' })).toBeVisible()
  expect((await store.materialCatalog.read()).filter(item => item.name === 'NuArk blend')).toMatchObject([{ code: 'MAT-0001' }])
  expect((await store.inventory.read()).movements).toHaveLength(0)
}

async function editThreshold(page: Page) {
  await ask(page, 'Edit material MAT-0001, reorder 20 units')
  await expect(page.getByText(/Check the reorder unit/)).toBeVisible()
  await ask(page, 'Edit material MAT-0001, reorder 200 g, lead 2 days, safety 0 days')
  await expect(field(page, 'Material name')).toBeDisabled()
  await expect(field(page, 'Supplier GTIN')).toHaveValue('4006381333931')
  await expect(field(page, 'Reorder level (g)')).toHaveValue('200')
  await expect(field(page, 'Lead time (days)')).toHaveValue('2')
  await expect(field(page, 'Safety stock (days)')).toHaveValue('0')
  await field(page, 'Reorder level (g)').fill('250')
  await button(page, 'Confirm changes').click()
}

async function reorder(page: Page) {
  await ask(page, 'Show low stock materials')
  const blend = button(page, 'View NuArk blend MAT-0001')
  await expect(blend).toContainText('Reorder')
  await ask(page, 'Receive 0.25 kg of 4006381333931')
  await expect(field(page, 'Material name')).toHaveValue('NuArk blend')
  await expect(field(page, 'Quantity (g)')).toHaveValue('250')
  await button(page, 'Confirm receipt').click()
  await expect(page.getByText('250 g available')).toBeVisible()
  await expect(page.getByText(/250 g on hand without a purchase price/)).toBeVisible()
  await button(page, 'Back to materials').click()
  await expect(blend).toHaveCount(0)
  await editThreshold(page)
  await expect(page.getByText('Reorder at 250 g or less')).toBeVisible()
  await button(page, 'Back to materials').click()
  await expect(blend).toContainText('Reorder')
  expect(await fits(page)).toBe(true)
}

async function packaging(page: Page) {
  await ask(page, 'Add packaging NuArk sleeve, category Sleeves, code NS-1, reorder 5 units')
  await expect(page.getByRole('combobox', { name: 'Material type' })).toHaveValue('packaging')
  await expect(field(page, 'Material name')).toHaveValue('NuArk sleeve')
  await expect(field(page, 'Category')).toHaveValue('Sleeves')
  await expect(field(page, 'Item code')).toHaveValue('NS-1')
  await expect(field(page, 'Reorder level (units)')).toHaveValue('5')
  await button(page, 'Confirm material').click()
  await expect(page.getByRole('heading', { name: 'NuArk sleeve' })).toBeVisible()
  await button(page, 'Quick receipt').click()
  await expect(page.getByRole('combobox', { name: 'Material type' })).toHaveValue('packaging')
  await field(page, 'Quantity (units)').fill('15')
  await button(page, 'Confirm receipt').click()
  await expect(page.getByText('15 units available')).toBeVisible()
}

async function disposeExpired(page: Page, store: Store) {
  await ask(page, 'Show expired materials')
  await button(page, 'View Wheat flour ING-0001').click()
  await expect(page.getByText('0 g available')).toBeVisible()
  await expect(page.getByText(/200 g expired. Keep aside/)).toBeVisible()
  await button(page, 'Report disposal').click()
  await page.getByRole('combobox', { name: 'Supplier lot' }).selectOption({ index: 1 })
  await field(page, 'Disposal quantity (g)').fill('200')
  await field(page, 'Reason').fill('Expired')
  await button(page, 'Confirm disposal report').click()
  await button(page, 'Approve').click()
  await expect(page.getByRole('dialog')).toContainText('City Mill · A1')
  await button(page, 'Confirm approval').click()
  await expect(page.getByText('Report approved.')).toBeVisible()
  const view = await store.inventory.read()
  expect(view.balances.find(row => row.name === 'Wheat flour')).toMatchObject({ onHand: 0, disposed: 200 })
  expect(view.lots?.[0].remaining).toBe(0)
  expect(await fits(page)).toBe(true)
}

test('mobile stock, custom codes, receipt by GTIN, low stock and expired lot disposal', async ({ page }) => {
  test.setTimeout(90_000)
  let day = '2026-12-18'
  const store = await openStore(undefined, () => new Date(day + 'T08:00:00+05:30'))
  const app = buildApp(store, { baseUrl: 'http://127.0.0.1:1', model: 'default' })
  try {
    await app.register(fastifyStatic, { root: resolve('dist') })
    await page.setViewportSize({ width: 360, height: 800 })
    await page.goto(await app.listen({ host: '127.0.0.1', port: 0 }))
    await create(page, store)
    await reorder(page)
    await packaging(page)
    await store.materialBills.receive({
      operationId: randomUUID(), supplier: 'City Mill', invoiceNumber: 'A1', invoiceDate: day,
      lines: [{ code: 'ING-0001', quantity: 200, amount: 1200, tax: 0, expiry: day }],
    }, 'chef')
    day = '2026-12-19'
    await page.reload()
    await disposeExpired(page, store)
  } finally {
    await page.close()
    await app.close()
    await store.close()
  }
})
