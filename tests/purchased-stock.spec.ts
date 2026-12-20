import { resolve } from 'node:path'
import fastifyStatic from '@fastify/static'
import { expect, test, type Page } from '@playwright/test'
import { buildSignedInApp as buildApp } from './fixture-app'
import { openStore } from '../server/store'
import { button } from './batch-fixture'
import { ask } from './practice-day/setup'
import { openWorkspace } from './workspace'

const code = '00123456'
const name = 'Lime Soda'
const today = '2026-12-16'
const add = (page: Page) => button(page, 'Add ' + name)
type Store = Awaited<ReturnType<typeof openStore>>

async function createProduct(page: Page, coded: boolean) {
  await openWorkspace(page, 'Menu items')
  await button(page, 'Add item').click()
  const editor = page.getByRole('dialog')
  await editor.getByLabel('Item name').fill(name)
  await editor.getByLabel('Category').fill('Drinks')
  await editor.getByLabel('Price (₹)').fill('50')
  await editor.getByLabel('Stock rule').selectOption('purchased')
  const barcode = editor.getByLabel('Barcode')
  if (coded) {
    await barcode.focus()
    await page.keyboard.type(code)
    await page.keyboard.press('Enter')
  }
  await expect(barcode).toHaveValue(coded ? code : '')
  await button(page, 'Save item').click()
  await expect(editor).toBeHidden()
  await button(page, 'Point of sale').click()
  await expect(add(page)).toBeDisabled()
  await expect(button(page, 'Add Sourdough Loaf')).toBeDisabled()
  await expect(button(page, 'Add Cappuccino')).toBeEnabled()
}

async function delivery(page: Page, prompt: boolean, coded: boolean) {
  if (prompt) {
    const item = coded ? 'barcode ' + code : 'item ' + name
    await ask(page, 'Receive 2 of ' + item + ', lot SODA-06, mfg 2026-12-10, exp 2026-12-25')
    await expect(page.getByLabel('Supplier lot')).toHaveValue('SODA-06')
    await expect(page.getByLabel('Manufacture date')).toHaveValue('2026-12-10')
    await expect(page.getByLabel('Expiry date')).toHaveValue('2026-12-25')
  }
  else {
    await openWorkspace(page, 'Batches')
    await button(page, 'Receive resale product').click()
    if (coded) {
      await page.getByLabel('Product barcode').fill(code)
      await page.getByLabel('Product barcode').press('Enter')
      await expect(page.getByLabel('Supplier lot')).toBeFocused()
    } else await page.getByRole('combobox', { name: 'Resale product', exact: true }).selectOption({ label: name })
    await page.getByLabel('Quantity', { exact: true }).fill('2')
  }
  await expect(page.getByRole('combobox', { name: 'Resale product', exact: true }).locator('option:checked')).toHaveText(name)
  await expect(page.getByLabel('Product barcode')).toHaveValue(coded ? code : '')
  await expect(page.getByLabel('Quantity', { exact: true })).toHaveValue('2')
  await reviewDelivery(page)
}

async function reviewDelivery(page: Page) {
  await page.getByLabel('Supplier lot').fill('SODA-07')
  await page.getByLabel('Manufacture date').fill('2026-12-10')
  await page.getByLabel('Expiry date').fill('2026-12-25')
  await button(page, 'Review product receipt').click()
  const dialog = page.getByRole('dialog', { name: 'Review product receipt' })
  await expect(dialog).toContainText('SODA-07')
  await expect(dialog).toContainText('2 units')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(page.viewportSize()?.width)
}

async function retryReceipt(page: Page, store: Store) {
  const ids: string[] = []
  await page.route('**/api/purchases', async route => {
    ids.push(route.request().postDataJSON().operationId)
    if (ids.length > 1) return route.continue()
    expect((await route.fetch()).ok()).toBe(true)
    await route.abort()
  })
  await button(page, 'Confirm product receipt').click()
  await expect(button(page, 'Retry product receipt')).toBeVisible()
  await page.reload()
  await openWorkspace(page, 'Batches')
  await button(page, 'Retry product receipt').click()
  await expect(page.getByText(/2 received at outlet/)).toBeVisible()
  expect(ids).toEqual([expect.any(String), ids[0]])
  expect((await store.batches.read()).plans).toHaveLength(1)
}

async function sell(page: Page, store: Store, coded: boolean) {
  await button(page, 'Point of sale').click()
  await expect(add(page)).toBeEnabled()
  const scan = page.getByLabel('Search menu')
  await scan.fill(coded ? code : name)
  if (coded) await scan.press('Enter')
  else await add(page).click()
  await expect(button(page, 'Clear')).toBeEnabled()
  await add(page).click()
  await expect(add(page)).toBeDisabled()
  await button(page, 'Charge').click()
  await button(page, 'Confirm cash').click()
  await expect(page.getByRole('dialog')).toContainText('Payment complete')
  const [{ productId }] = (await store.batches.read()).plans
  expect((await store.today()).sales).toMatchObject([{ total: 10000, batches: [{ productId, batch: 1, quantity: 2 }] }])
  expect((await store.stock.read())[productId].outlet).toBe(0)
  await button(page, 'New order').click()
  await expect(add(page)).toBeDisabled()
}

for (const coded of [true, false]) for (const prompt of [true, false]) {
  const scenario = (coded ? 'barcode' : 'item name') + (prompt ? ' prompt' : ' manual receipt')
  test('a supplier lot goes from zero to sale and back to zero via ' + scenario, async ({ page }) => {
    test.setTimeout(90_000)
    const store = await openStore(undefined, () => new Date(today + 'T09:00:00Z'))
    const app = buildApp(store, prompt ? { baseUrl: 'http://127.0.0.1:1', model: 'default' } : undefined)
    try {
      await app.register(fastifyStatic, { root: resolve('dist') })
      await page.goto(await app.listen({ host: '127.0.0.1', port: 0 }))
      await createProduct(page, coded)
      if (prompt) await page.setViewportSize({ width: 375, height: 812 })
      await delivery(page, prompt, coded)
      expect((await store.batches.read()).plans).toEqual([])
      await retryReceipt(page, store)
      await page.setViewportSize({ width: 1280, height: 900 })
      await sell(page, store, coded)
    } finally {
      await page.goto('about:blank')
      await app.close()
      await store.close()
    }
  })
}
