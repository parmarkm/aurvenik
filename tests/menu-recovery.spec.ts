import { openWorkspace } from './workspace'
import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import { catalog } from '../shared/catalog'
import { menuEditSchema, type MenuData, type MenuEdit } from '../shared/products'
import { defaultSettings } from '../shared/settings'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

async function stockMenu(page: Page) {
  const ai = { ...defaultSettings.ai, enabled: true, model: 'default', catalog: 'info' }
  const products = [
    { ...catalog[0], active: true, barcode: '00123456' },
    { ...catalog[1], active: true, barcode: '200000000001' },
    { ...catalog[2], active: true, barcode: undefined },
  ]
  const batches = [{ number: 1, bakery: 0, outlet: 0 }]
  const menu: MenuData = { revision: 0, products, stock: { bread: { bakery: 0, outlet: 0, batches } } }
  const edits: MenuEdit[] = []
  await page.route('**/api/menu', route => {
    if (route.request().method() === 'PUT') edits.push(menuEditSchema.parse(route.request().postDataJSON()))
    return route.fulfill({ json: menu })
  })
  await page.route('**/api/assistant/menu', () => { throw new Error('Stock rules must be handled locally.') })
  await page.route('**/api/settings', route => route.fulfill({ json: { ...defaultSettings, ai } }))
  await page.goto('/')
  await openWorkspace(page, 'Menu items')
  return edits
}

test('a local rule prompt opens an editable item without committing the proposal', async ({ page }) => {
  const edits = await stockMenu(page)
  await button(page, 'Edit with AI').click()
  const input = page.getByLabel('Menu instructions')
  await input.fill('Set stock rule for barcode 200000000001 to made to order')
  await button(page, 'Review change').click()
  await expect(page.getByRole('alert')).toContainText('stock rule is locked')
  await input.fill('Set stock rule for barcode 00123456 to bought for resale')
  await button(page, 'Review change').click()
  await expect(page.getByLabel('Stock rule')).toHaveValue('purchased')
  await expect(page.getByLabel('Barcode', { exact: true })).toHaveValue('00123456')
  expect(edits).toHaveLength(0)
  await page.getByLabel('Stock rule').selectOption('batch')
  await button(page, 'Save item').click()
  await expect(page.getByRole('dialog')).toBeHidden()
  expect(edits.map(edit => edit.product)).toMatchObject([{ id: 'coffee', stockMode: 'batch', barcode: '00123456' }])
})

test('a missing barcode can be generated and a batch keeps its rule at zero stock', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 })
  const edits = await stockMenu(page)
  const bread = button(page, 'Edit Sourdough Loaf')
  await expect(bread).toContainText('No outlet stock')
  await bread.click()
  await expect(page.getByLabel('Stock rule')).toBeDisabled()
  await button(page, 'Cancel').click()
  await expect(button(page, 'Edit Club Sandwich')).toContainText('Needs barcode')
  await button(page, 'Edit Club Sandwich').click()
  await button(page, 'Generate').click()
  await expect(page.getByLabel('Barcode', { exact: true })).toHaveValue('200000000004')
  expect(edits).toHaveLength(0)
  await button(page, 'Save item').click()
  await expect(page.getByRole('dialog')).toBeHidden()
  expect(edits.map(edit => edit.product)).toMatchObject([{ id: 'sandwich', barcode: '200000000004' }])
})

test('a pre-menu pending checkout retries its exact payload, then requires price review on a stale result', async ({ page }) => {
  const products = catalog.map(item => ({ ...item, price: 13000, active: true }))
  await page.route('**/api/menu', route => route.fulfill({ json: { revision: 1, products } }))
  const pending = { operationId: randomUUID(), service: 'Dine in', items: [{ productId: 'coffee', quantity: 1 }] }
  await page.addInitScript(value => sessionStorage.setItem('aurvenik.pending.cash.v1', JSON.stringify(value)), pending)
  const submissions: unknown[] = []
  await page.route('**/api/checkout', route => {
    submissions.push(route.request().postDataJSON())
    return route.fulfill({ status: 412, json: { message: 'Refresh' } })
  })
  await page.goto('/')
  await button(page, 'Retry checkout').click()
  await button(page, 'Refresh and review').click()
  expect(submissions).toEqual([pending])
  await expect(page.getByRole('complementary')).toContainText('₹130')
  await button(page, 'Charge').click()
  await button(page, 'Confirm cash').click()
  await expect(button(page, 'Refresh and review')).toBeVisible()
  expect(submissions).toEqual([pending, { ...pending, menuRevision: 1 }])
})

async function slowProposal(page: Page) {
  const ai = { ...defaultSettings.ai, enabled: true, model: 'default', catalog: 'info' }
  await page.route('**/api/settings', route => route.fulfill({ json: { ...defaultSettings, ai } }))
  const endpoint = '**/api/assistant/menu'
  let release = () => {}
  const pending = new Promise<void>(resolve => { release = resolve })
  await page.route(endpoint, async route => {
    await pending
    await route.fulfill({ json: { ...catalog[0], active: true, price: 13000 } })
  })
  await page.goto('/')
  await openWorkspace(page, 'Menu items')
  await button(page, 'Edit with AI').click()
  await page.getByLabel('Menu instructions').fill('Set Cappuccino to ₹130')
  const arrival = page.waitForRequest(endpoint)
  await button(page, 'Review change').click()
  await arrival
  return async () => {
    const response = page.waitForResponse(endpoint)
    release()
    await (await response).finished()
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  }
}

test('late menu suggestions cannot replace the item being edited manually', async ({ page }) => {
  const reply = await slowProposal(page)
  await button(page, 'Edit Masala Chai').click()
  await reply()
  await expect(page.getByLabel('Item name')).toHaveValue('Masala Chai')
  await expect(page.getByRole('dialog')).toContainText('Masala Chai')
  await expect(page.getByRole('dialog')).not.toContainText('Cappuccino')
})

test('closing menu AI before its response prevents the dialog from opening', async ({ page }) => {
  const reply = await slowProposal(page)
  await button(page, 'Edit with AI').click()
  await reply()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('a price change before Charge requires a refreshed basket before taking cash', async ({ page }) => {
  let revision = 0
  await page.route('**/api/menu', route => {
    const products = catalog.map(p => ({ ...p, active: true, price: revision ? 13500 : p.price }))
    return route.fulfill({ json: { revision, products } })
  })
  await page.goto('/')
  await button(page, 'Add Cappuccino').click()
  revision++
  await button(page, 'Charge').click()
  await button(page, 'Refresh and review').click()
  await expect(page.getByRole('complementary')).toContainText('₹135')
  await expect(button(page, 'Confirm cash')).not.toBeVisible()
  await button(page, 'Charge').click()
  await expect(page.getByRole('dialog')).toContainText('₹135')
})
