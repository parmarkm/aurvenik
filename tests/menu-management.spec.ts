import { openWorkspace } from './workspace'
import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import { catalog } from '../shared/catalog'
import { menuEditSchema, nextBarcode, type MenuData, type MenuEdit } from '../shared/products'
import { defaultSettings } from '../shared/settings'
import { button } from './batch-fixture'

const bun = { name: 'Masala Bun', category: 'Snacks', price: 4575, active: true, stockMode: 'made-to-order', barcode: nextBarcode(catalog) }
const prompt = 'Set Cappuccino to ₹130.25'

function cart(page: Page) {
  return page.getByRole('complementary', { name: 'Current order' })
}

function apply(menu: MenuData, edit: MenuEdit) {
  expect(edit.revision).toBe(menu.revision)
  const product = { ...edit.product, id: edit.product.id ?? randomUUID() }
  const products = edit.product.id
    ? menu.products.map(item => item.id === product.id ? product : item)
    : [...menu.products, product]
  return { revision: menu.revision + 1, products }
}

async function mockMenu(page: Page, loseReply: boolean) {
  const products = catalog.map(product => ({ ...product, active: true }))
  products.find(product => product.id === 'bread')!.stockMode = 'made-to-order'
  let menu: MenuData = { revision: 0, products }
  const requests: MenuEdit[] = []
  await page.route('**/api/menu', route => {
    const request = route.request()
    if (request.method() === 'GET') return route.fulfill({ json: menu })
    expect(request.method()).toBe('PUT')
    const edit = menuEditSchema.parse(request.postDataJSON())
    requests.push(edit)
    if (loseReply && requests.length === 2) {
      expect(edit).toEqual(requests[0])
    } else {
      menu = apply(menu, edit)
    }
    if (loseReply && requests.length === 1) return route.abort()
    return route.fulfill({ json: menu })
  })
  return requests
}

async function openCounter(page: Page, { enabled = false, loseReply = false } = {}) {
  const requests = await mockMenu(page, loseReply)
  const ai = enabled ? { ...defaultSettings.ai, enabled, model: 'default', catalog: 'info' } : defaultSettings.ai
  await page.route('**/api/settings', route => route.fulfill({ json: { ...defaultSettings, ai } }))
  await page.route('**/api/status', route => route.fulfill({ json: { assistant: enabled } }))
  await page.route('**/api/checkout', () => { throw new Error('Menu edits must never record a sale.') })
  await page.route('**/api/assistant/menu', route => {
    expect(enabled).toBe(true)
    expect(route.request().method()).toBe('POST')
    expect(route.request().postDataJSON()).toEqual({ prompt, revision: 0 })
    return route.fulfill({ json: { ...catalog[0], price: 13025, active: true } })
  })
  await page.goto('/')
  return requests
}

async function addBun(page: Page) {
  await openWorkspace(page, 'Menu items')
  await button(page, 'Add item').click()
  const editor = page.getByRole('dialog')
  await editor.getByLabel('Item name').fill(bun.name)
  await editor.getByLabel('Category').fill(bun.category)
  await editor.getByLabel('Price (₹)').fill('45.75')
  await expect(editor.getByLabel('Stock rule')).toHaveValue('batch')
  await editor.getByLabel('Stock rule').selectOption(bun.stockMode)
  await expect(editor.getByLabel('Barcode')).toHaveValue(bun.barcode)
  await expect(editor.getByLabel('Available for sale')).toBeChecked()
  await button(page, 'Save item').click()
}

async function returnToCounter(page: Page) {
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await button(page, 'Point of sale').click()
}

test('mobile manual creation with AI off adds a category and a sellable item', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 })
  const requests = await openCounter(page)
  await addBun(page)
  await returnToCounter(page)
  expect(requests.map(request => request.product)).toEqual([bun])
  await button(page, 'Snacks').click()
  await expect(button(page, 'Add Cappuccino')).toHaveCount(0)
  await button(page, 'Add Masala Bun').click()
  await page.getByRole('button', { name: /View order/ }).click()
  await expect(cart(page)).toContainText('₹45.75')
  await expect(button(page, 'Charge')).toBeEnabled()
})

test('a cashier can correct a proposed AI price before applying it to the counter', async ({ page }) => {
  const requests = await openCounter(page, { enabled: true })
  await button(page, 'Add Cappuccino').click()
  await openWorkspace(page, 'Menu items')
  await button(page, 'Edit with AI').click()
  await page.getByLabel('Menu instructions').fill(prompt)
  await button(page, 'Review change').click()
  const editor = page.getByRole('dialog')
  await expect(editor.getByLabel('Item name')).toHaveValue('Cappuccino')
  await expect(editor.getByLabel('Price (₹)')).toHaveValue('130.25')
  expect(requests).toHaveLength(0)
  await editor.getByLabel('Price (₹)').fill('137.25')
  await button(page, 'Save item').click()
  await returnToCounter(page)
  expect(requests.map(request => request.product)).toEqual([{ ...catalog[0], price: 13725, active: true }])
  await expect(button(page, 'Add Cappuccino')).toContainText('₹137.25')
  await expect(cart(page)).toContainText('₹137.25')
  await button(page, 'Add Cappuccino').click()
  await button(page, 'Charge').click()
  await expect(page.getByRole('dialog')).toContainText('₹274.5')
})

test('archiving an item blocks payment until it is removed from the existing order', async ({ page }) => {
  await openCounter(page)
  await button(page, 'Add Cappuccino').click()
  await button(page, 'Add Sourdough Loaf').click()
  await openWorkspace(page, 'Menu items')
  await button(page, 'Edit Cappuccino').click()
  await page.getByLabel('Available for sale').uncheck()
  await button(page, 'Save item').click()
  await returnToCounter(page)
  await expect(button(page, 'Add Cappuccino')).toHaveCount(0)
  await expect(button(page, 'Charge')).toBeDisabled()
  await button(page, 'Remove Cappuccino').click()
  await expect(button(page, 'Charge')).toBeEnabled()
  await expect(cart(page)).toContainText('₹60')
})

test('retry after a lost save acknowledgement reuses the original edit and adds one item', async ({ page }) => {
  const requests = await openCounter(page, { loseReply: true })
  await addBun(page)
  await button(page, 'Retry save').click()
  await returnToCounter(page)
  expect(requests).toHaveLength(2)
  expect(requests[1]).toEqual(requests[0])
  await expect(button(page, 'Add Masala Bun')).toHaveCount(1)
})

test('an unavailable assistant leaves the menu untouched and manual editing available', async ({ page }) => {
  const requests = await openCounter(page, { enabled: true })
  const message = 'The model timed out.'
  await page.route('**/api/assistant/menu', route => route.fulfill({ status: 503, json: { message } }))
  await openWorkspace(page, 'Menu items')
  await button(page, 'Edit with AI').click()
  await page.getByLabel('Menu instructions').fill(prompt)
  await button(page, 'Review change').click()
  await expect(page.getByText(message)).toBeVisible()
  expect(requests).toHaveLength(0)
  await button(page, 'Edit Cappuccino').click()
  const price = page.getByRole('dialog').getByLabel('Price (₹)')
  await expect(price).toHaveValue(/^120(?:\.00)?$/)
  await price.fill('130.25')
  await button(page, 'Save item').click()
  await returnToCounter(page)
  await expect(button(page, 'Add Cappuccino')).toContainText('₹130.25')
})
