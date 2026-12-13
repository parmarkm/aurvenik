import { openWorkspace } from './workspace'
import { expect, type Page } from '@playwright/test'
import { batchInputSchema, type BatchInput, type BatchPlan } from '../shared/batches'
import { catalog } from '../shared/catalog'
import { defaultSettings } from '../shared/settings'

export const prompt = 'Generate a new batch of 10 bread packets, mfg today, exp +7 days, generate barcode and ingredients details'
export const draft = { productId: 'bread', quantity: 10, days: 7, manufactured: '2026-12-29', recipeRevision: 2, menuRevision: 4 }
export const ingredients = [{ id: 'flour', name: 'Flour', grams: 450 }, { id: 'water', name: 'Water', grams: 240 }]

export function button(page: Page, name: string) {
  return page.getByRole('button', { name, exact: true })
}

export async function setup(page: Page, loseReply = false, yieldUnits?: number) {
  const writes: BatchInput[] = []
  const plans: BatchPlan[] = []
  const book = { plans, today: draft.manufactured }
  const menu = { revision: 4, products: catalog.map(item => ({ ...item, active: true })) }
  const recipes = [{ productId: 'bread', revision: 2, ingredients, yieldUnits }]
  const ai = { ...defaultSettings.ai, enabled: true, model: 'default', catalog: 'info' }
  await page.route('**/api/settings', route => route.fulfill({ json: { ...defaultSettings, ai } }))
  await page.route('**/api/menu', route => route.fulfill({ json: menu }))
  await page.route('**/api/recipes', route => route.fulfill({ json: recipes }))
  await page.route('**/api/batches', route => {
    if (route.request().method() === 'GET') return route.fulfill({ json: book })
    expect(route.request().method()).toBe('PUT')
    const edit = batchInputSchema.parse(route.request().postDataJSON())
    writes.push(edit)
    if (!plans.length) plans.push({ ...edit, name: 'Sourdough Loaf', number: 1, expiry: '2027-01-05', ingredients, yieldUnits })
    if (loseReply && writes.length === 1) return route.abort()
    return route.fulfill({ json: plans[0] })
  })
  await page.goto('/')
  await openWorkspace(page, 'Batches')
  await expect(button(page, 'Plan batch')).toBeEnabled()
  return { writes, book, recipes, menu }
}

export async function manual(page: Page) {
  await button(page, 'Plan batch').click()
  await page.getByLabel('Menu item', { exact: true }).selectOption('bread')
  await page.getByLabel('Packets').fill('10')
  await page.getByLabel('Expiry after (days)').fill('7')
}

export async function ask(page: Page) {
  await button(page, 'Batch AI').click()
  await page.getByLabel('Batch instructions').fill(prompt)
  await button(page, 'Review suggestion').click()
}

export async function preview(page: Page) {
  await button(page, 'Review plan').click()
  const review = page.getByRole('dialog')
  await expect(review).toContainText('10 packets planned')
  await expect(review).toContainText('29 Dec 2026')
  await expect(review).toContainText('5 Jan 2027')
  await expect(review).toContainText('Recipe v2')
  await expect(review).toContainText('one recipe')
  await expect(review).toContainText('450 g')
}
