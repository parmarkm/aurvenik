import { openWorkspace } from './workspace'
import { expect, test, type Page } from '@playwright/test'
import { catalog } from '../shared/catalog'
import { menuEditSchema, type MenuEdit, type MenuProduct } from '../shared/products'
import { defaultSettings } from '../shared/settings'

const barcode = '00123456'
const coffee = { ...catalog[0], active: true, barcode: undefined }
const loaf = { ...catalog[1], active: true, stockMode: 'made-to-order' as const, barcode: '123456' }
const archived = { ...catalog[2], active: false, barcode: '00987654' }
const cart = (page: Page) => page.getByRole('complementary', { name: 'Current order' })
const search = (page: Page) => page.getByRole('textbox', { name: 'Search menu' })
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

async function counter(page: Page, { assigned = true, enabled = false } = {}) {
  const ai = { ...defaultSettings.ai, enabled, model: 'default', catalog: 'info' }
  const edits: MenuEdit[] = []
  let item: MenuProduct = assigned ? { ...coffee, barcode } : coffee
  await page.route('**/api/**', route => { throw new Error('Unexpected request ' + route.request().url()) })
  await page.route('**/api/intelligence', route => {
    expect(route.request().method()).toBe('GET')
    return route.fulfill({ json: { state: 'starting', stale: true, intervalMs: 60_000 } })
  })
  await page.route('**/api/settings', route => route.fulfill({ json: { ...defaultSettings, ai } }))
  await page.route('**/api/status', route => route.fulfill({ json: { assistant: enabled } }))
  await page.route('**/api/menu', route => {
    if (route.request().method() !== 'GET') {
      expect(route.request().method()).toBe('PUT')
      const edit = menuEditSchema.parse(route.request().postDataJSON())
      expect(edit.revision).toBe(edits.length)
      expect(edit.product.id).toBe(coffee.id)
      item = { ...edit.product, id: coffee.id }
      edits.push(edit)
    }
    return route.fulfill({ json: { revision: edits.length, products: [item, loaf, archived] } })
  })
  await page.goto('/')
  return edits
}

async function scan(page: Page, code = barcode) {
  await search(page).focus()
  await page.keyboard.type(code)
  await page.keyboard.press('Enter')
}

async function review(page: Page, quantity: number) {
  const prompt = 'Add ' + quantity + ' of barcode ' + barcode
  await page.route('**/api/assistant/order', route => {
    expect(route.request().postDataJSON()).toEqual({ revision: 0, prompt, basket: { service: 'Dine in', items: [] } })
    return route.fulfill({ json: { service: 'Dine in', items: [{ productId: coffee.id, quantity }] } })
  })
  await button(page, 'Order with AI').click()
  await page.getByLabel('Order instructions').fill(prompt)
  await button(page, 'Review order').click()
  await expect(button(page, 'Apply to order')).toBeVisible()
}

async function editCode(page: Page, before: string, after: string) {
  await button(page, 'Edit Cappuccino').click()
  const input = page.getByRole('dialog').getByLabel('Barcode')
  await expect(input).toHaveValue(before)
  await input.fill(after)
  await button(page, 'Save item').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
}

test('a barcode retains leading zeros and clearing it keeps an active item sellable by name', async ({ page }) => {
  const edits = await counter(page, { assigned: false })
  await openWorkspace(page, 'Menu items')
  await editCode(page, '', barcode)
  expect(edits[0].product).toEqual({ ...coffee, barcode })
  await button(page, 'Point of sale').click()
  await scan(page)
  await expect(cart(page)).toContainText('₹120')
  await openWorkspace(page, 'Menu items')
  await editCode(page, barcode, '')
  expect(edits[1].product).toEqual(coffee)
  await button(page, 'Point of sale').click()
  await search(page).fill('Cappuccino')
  await button(page, 'Add Cappuccino').click()
  await expect(cart(page)).toContainText('₹240')
})

test('a scanner can send consecutive codes without refocusing or submitting payment', async ({ page }) => {
  await counter(page)
  await search(page).focus()
  for (const total of ['₹120', '₹240']) {
    await page.keyboard.type(barcode)
    await page.keyboard.press('Enter')
    await expect(search(page)).toHaveValue('')
    await expect(search(page)).toBeFocused()
    await expect(cart(page)).toContainText(total)
  }
  await expect(cart(page).getByRole('listitem')).toHaveCount(1)
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('mobile scanning distinguishes codes with different leading zeros', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 })
  await counter(page)
  await scan(page, loaf.barcode)
  await page.getByRole('button', { name: /View order/ }).click()
  await expect(cart(page)).toContainText('Sourdough Loaf')
  await expect(cart(page)).toContainText('₹60')
  await expect(cart(page)).not.toContainText('Cappuccino')
})

for (const code of ['12345', '0123456', archived.barcode]) {
  test('barcode ' + code + ' cannot change an order when invalid, unknown or archived', async ({ page }) => {
    await counter(page)
    await button(page, 'Add Sourdough Loaf').click()
    await scan(page, code)
    await expect(page.getByRole('alert')).toBeVisible()
    await expect(cart(page)).toContainText('₹60')
    await expect(cart(page).getByRole('listitem')).toHaveCount(1)
  })
}

test('barcode prompts preview the same product and a scan invalidates the proposal', async ({ page }) => {
  await counter(page, { enabled: true })
  await review(page, 2)
  const preview = page.getByRole('region', { name: 'Proposed order' })
  await expect(preview).toContainText('2 × Cappuccino')
  await expect(preview).toContainText('₹240')
  await expect(button(page, 'Charge')).toBeDisabled()
  await scan(page)
  await expect(page.getByText(/order changed/i)).toBeVisible()
  await expect(button(page, 'Apply to order')).toHaveCount(0)
  await expect(cart(page)).toContainText('₹120')
})

test('a scan cannot push an approved order above 99 units', async ({ page }) => {
  await counter(page, { enabled: true })
  await review(page, 99)
  await button(page, 'Apply to order').click()
  await expect(cart(page)).toContainText('₹11,880')
  await scan(page)
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(cart(page)).toContainText('₹11,880')
})

test('a proposed barcode can be corrected before saving and scanning', async ({ page }) => {
  const edits = await counter(page, { assigned: false, enabled: true })
  const prompt = 'Assign barcode 00123456 to Cappuccino'
  await page.route('**/api/assistant/menu', route => {
    expect(route.request().postDataJSON()).toEqual({ prompt, revision: 0 })
    return route.fulfill({ json: { ...coffee, barcode } })
  })
  await openWorkspace(page, 'Menu items')
  await button(page, 'Edit with AI').click()
  await page.getByLabel('Menu instructions').fill(prompt)
  await button(page, 'Review change').click()
  const input = page.getByRole('dialog').getByLabel('Barcode')
  await expect(input).toHaveValue(barcode)
  expect(edits).toEqual([])
  await input.fill('00123457')
  await input.press('Enter')
  await expect(button(page, 'Save item')).toBeVisible()
  expect(edits).toEqual([])
  await button(page, 'Save item').click()
  await button(page, 'Point of sale').click()
  expect(edits[0].product.barcode).toBe('00123457')
  await scan(page, '00123457')
  await expect(cart(page)).toContainText('₹120')
})
