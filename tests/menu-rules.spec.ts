import { openWorkspace } from './workspace'
import { expect, test, type Page } from '@playwright/test'
import { catalog } from '../shared/catalog'
import { menuEditSchema, type MenuData, type MenuEdit } from '../shared/products'
import { defaultSettings } from '../shared/settings'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

async function stockMenu(page: Page, sandwichActive = true) {
  const ai = { ...defaultSettings.ai, enabled: true, model: 'default', catalog: 'info' }
  const products = [
    { ...catalog[0], active: true, barcode: '00123456' },
    { ...catalog[1], active: true, barcode: '200000000001' },
    { ...catalog[2], active: sandwichActive, barcode: undefined },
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

test('an exact name opens one uncoded item for review even with the model offline', async ({ page }) => {
  const edits = await stockMenu(page)
  await button(page, 'Edit with AI').click()
  const input = page.getByLabel('Menu instructions')
  await input.fill('Edit item Club')
  await button(page, 'Review change').click()
  await expect(page.getByRole('alert')).toContainText('No item has this name')
  await input.fill('Set stock rule for item Club Sandwich to bought for resale')
  await button(page, 'Review change').click()
  await expect(page.getByLabel('Item name')).toHaveValue('Club Sandwich')
  await expect(page.getByLabel('Stock rule')).toHaveValue('purchased')
  await expect(page.getByLabel('Barcode', { exact: true })).toHaveValue('')
  expect(edits).toHaveLength(0)
  await button(page, 'Save item').click()
  await expect(page.getByRole('dialog')).toBeHidden()
  expect(edits[0].product).toMatchObject({ id: 'sandwich', stockMode: 'purchased' })
  expect(edits[0].product.barcode).toBeUndefined()
})

test('an active item can get a generated barcode and a batch keeps its rule at zero stock', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 })
  const edits = await stockMenu(page)
  const bread = button(page, 'Edit Sourdough Loaf')
  await expect(bread).toContainText('No outlet stock')
  await bread.click()
  await expect(page.getByLabel('Stock rule')).toBeDisabled()
  await button(page, 'Cancel').click()
  await button(page, 'Available').click()
  await expect(button(page, 'Edit Club Sandwich')).toContainText('Active')
  await button(page, 'Edit Club Sandwich').click()
  await button(page, 'Generate').click()
  await expect(page.getByLabel('Barcode', { exact: true })).toHaveValue('200000000004')
  expect(edits).toHaveLength(0)
  await button(page, 'Save item').click()
  await expect(page.getByRole('dialog')).toBeHidden()
  expect(edits.map(edit => edit.product)).toMatchObject([{ id: 'sandwich', barcode: '200000000004' }])
})

test('restoring an uncoded item checks a supplied code but accepts a blank one', async ({ page }) => {
  const edits = await stockMenu(page, false)
  await button(page, 'Edit Club Sandwich').click()
  await page.getByLabel('Available for sale').check()
  const barcode = page.getByLabel('Barcode', { exact: true })
  await barcode.fill('00123456')
  await button(page, 'Save item').click()
  await expect(page.getByRole('alert')).toContainText('already uses this barcode')
  await barcode.clear()
  await button(page, 'Save item').click()
  await expect(page.getByRole('dialog')).toBeHidden()
  expect(edits.map(edit => edit.product)).toEqual([{ ...catalog[2], active: true, barcode: undefined }])
})
