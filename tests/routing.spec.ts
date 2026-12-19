import { openWorkspace } from './workspace'
import { expect, test, type Page } from '@playwright/test'
import { catalog } from '../shared/catalog'
import { defaultSettings } from '../shared/settings'

const cake = { productId: 'pineapple', revision: 1 }
const egg = { id: 'egg', name: 'Egg', grams: 250 }
const menu = { revision: 5, products: catalog.map(item => ({ ...item, active: true })) }
const ai = { ...defaultSettings.ai, enabled: true, model: 'default', catalog: 'info' }
const reads = new Map<string, unknown>([
  ['/api/company', null],
  ['/api/intelligence', { state: 'starting', stale: true, intervalMs: 60_000 }],
  ['/api/menu', menu],
  ['/api/settings', { ...defaultSettings, ai }],
  ['/api/status', { assistant: true }],
  ['/api/sales/today', { day: '2026-12-13', total: 0, count: 0, sales: [] }],
  ['/api/holds', []],
  ['/api/recipes', [{ ...cake, ingredients: [egg] }]],
  ['/api/materials/catalog', [{ code: 'ING-0301', name: egg.name, kind: 'ingredient', source: 'starter', category: 'Dairy & eggs' }]],
  ['/api/inventory', { balances: [{ key: 'egg', name: egg.name, kind: 'ingredient', available: 425 }] }],
])
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const cart = (page: Page) => page.getByRole('complementary', { name: 'Current order' })

test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname
    expect(route.request().method(), 'A proposal must never write to ' + path).toBe('GET')
    expect(reads.has(path), path).toBe(true)
    return route.fulfill({ json: reads.get(path) })
  })
  await page.goto('/')
})

async function ask(page: Page, prompt: string) {
  await button(page, 'Ask AI').click()
  await page.getByRole('dialog').getByRole('textbox').fill(prompt)
  await button(page, 'Ask').click()
}

type Task = 'order' | 'menu' | 'hold' | 'recipe'

async function routePrompt(page: Page, task: Task, prompt: string, proposal: unknown, context = {}) {
  const calls: string[] = []
  await page.route('**/api/assistant', route => {
    expect(route.request().method()).toBe('POST')
    expect(route.request().postDataJSON()).toEqual({ prompt })
    calls.push('classify')
    return route.fulfill({ json: { task } })
  })
  await page.route('**/api/assistant/' + task, route => {
    expect(route.request().method()).toBe('POST')
    expect(route.request().postDataJSON()).toEqual({ prompt, ...context })
    calls.push(task)
    return route.fulfill({ json: proposal })
  })
  await ask(page, prompt)
  return () => expect(calls).toEqual(['classify', task])
}

test('Ask AI from Sales uses the current unpaid order and waits for approval', async ({ page }) => {
  await button(page, 'Takeaway').click()
  await button(page, 'Add Cappuccino').click()
  await openWorkspace(page, 'Sales')
  await expect(page.getByTestId('daily-total')).toHaveText('₹0')
  const prompt = 'Add one sourdough loaf'
  const basket = { service: 'Takeaway', items: [{ productId: 'coffee', quantity: 1 }] }
  const target = { ...basket, items: [...basket.items, { productId: 'bread', quantity: 1 }] }
  const check = await routePrompt(page, 'order', prompt, target, { revision: menu.revision, basket })
  await expect(page.getByLabel('Order instructions')).toHaveValue(prompt)
  await expect(page.getByRole('region', { name: 'Proposed order' })).toContainText('₹180')
  await expect(button(page, 'Point of sale')).toHaveAttribute('aria-pressed', 'true')
  await expect(cart(page)).toContainText('₹120')
  await expect(cart(page)).not.toContainText('Sourdough Loaf')
  await button(page, 'Apply to order').click()
  await expect(cart(page)).toContainText('₹180')
  await expect(button(page, 'Takeaway')).toHaveAttribute('aria-pressed', 'true')
  check()
})

test('Ask AI opens an editable price proposal and cancelling keeps the original menu', async ({ page }) => {
  const item = { ...menu.products[0], price: 13025 }
  const check = await routePrompt(page, 'menu', 'Set Cappuccino to ₹130.25', item, { revision: menu.revision })
  const editor = page.getByRole('dialog')
  await expect(editor.getByLabel('Item name')).toHaveValue('Cappuccino')
  await expect(editor.getByLabel('Price (₹)')).toHaveValue('130.25')
  await button(page, 'Cancel').click()
  await expect(page).toHaveTitle('Aurvenik · Menu items')
  await expect(button(page, 'Edit Cappuccino')).toContainText('₹120')
  check()
})

test('a mobile hold opens one dialog and leaves the order unpaid', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 })
  await button(page, 'Add Cappuccino').click()
  const task = { action: 'hold', label: 'Table 4' }
  const check = await routePrompt(page, 'hold', 'Hold this order as Table 4', task)
  await expect(page.getByLabel('Order label')).toHaveValue('Table 4')
  await expect(page.getByRole('dialog', { includeHidden: true })).toHaveCount(1)
  await expect(page.getByRole('dialog', { name: 'Held orders' })).toContainText('₹120')
  await expect(button(page, 'Hold order')).toBeEnabled()
  await button(page, 'Close').click()
  await expect(page.getByRole('button', { name: /View order/ })).toContainText('₹120')
  check()
})

test('recipe routing loads the current weights and opens the normal review flow', async ({ page }) => {
  const prompt = 'Change Egg in Pineapple Cake from 250g to 300g'
  const change = { action: 'set', ingredientId: egg.id, expectedGrams: egg.grams, grams: 300 }
  const check = await routePrompt(page, 'recipe', prompt, { ...cake, menuRevision: menu.revision, change })
  const editor = page.getByRole('dialog')
  await expect(editor.getByLabel('New weight (g)')).toHaveValue('300')
  await expect(editor).toContainText('Pineapple Cake')
  await button(page, 'Review recipe').click()
  await expect(editor).toContainText('250 g')
  await expect(editor).toContainText('300 g')
  await expect(editor).toContainText('ING-0301 · 425 g available')
  await expect(button(page, 'Save change')).toBeVisible()
  await button(page, 'Close').click()
  await expect(page).toHaveTitle('Aurvenik · Recipes')
  await expect(button(page, 'Edit Egg')).toBeVisible()
  check()
})

test('closing Ask AI before classification finishes prevents a late navigation', async ({ page }) => {
  let release!: () => void
  const pending = new Promise<void>(resolve => { release = resolve })
  await page.route('**/api/assistant', async route => {
    await pending
    await route.fulfill({ json: { task: 'menu' } })
  })
  await button(page, 'Add Cappuccino').click()
  const sent = page.waitForRequest('**/api/assistant')
  await ask(page, 'Set Cappuccino to ₹130.25')
  const request = await sent
  await button(page, 'Close').click()
  release()
  await (await request.response())?.finished()
  await button(page, 'Add Sourdough Loaf').click()
  await expect(button(page, 'Point of sale')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(cart(page)).toContainText('₹180')
})

test('declining navigation from settings preserves an unsaved business name', async ({ page }) => {
  await openWorkspace(page, 'Settings')
  await page.getByLabel('Business name').fill('Unpublished Bakery')
  await page.route('**/api/assistant', route => route.fulfill({ json: { task: 'menu' } }))
  const warning = page.waitForEvent('dialog')
  const request = ask(page, 'Set Cappuccino to ₹130')
  const confirmation = await warning
  expect(confirmation.message()).toBe('Discard unsaved changes?')
  await confirmation.dismiss()
  await request
  await button(page, 'Close').click()
  await expect(page.getByLabel('Business name')).toHaveValue('Unpublished Bakery')
  await expect(page).toHaveTitle('Aurvenik · Settings')
})
