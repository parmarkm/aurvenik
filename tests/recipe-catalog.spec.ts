import { resolve } from 'node:path'
import fastifyStatic from '@fastify/static'
import { expect, test, type Page } from '@playwright/test'
import { buildApp } from '../server/app'
import { openStore } from '../server/store'
import { button } from './batch-fixture'
import { addLoaf, ask, staff } from './practice-day/setup'
import { openWorkspace } from './workspace'

async function addIngredient(page: Page) {
  await openWorkspace(page, 'Recipes')
  await button(page, 'Practice Loaf recipe').click()
  await button(page, 'Create recipe').click()
  const ingredient = page.getByLabel('Ingredient 1', { exact: true })
  await expect(button(page, 'Review recipe')).toBeEnabled()
  await ingredient.fill('ING-0001')
  await page.getByLabel('Grams 1').fill('500')
  await expect(ingredient).toHaveValue('Wheat flour')
  await button(page, 'Review recipe').click()
  const review = page.getByRole('dialog')
  await expect(review).toContainText('Wheat flour')
  await expect(review).toContainText('ING-0001 · 0 g available')
  await button(page, 'Save recipe').click()
  await expect(review).toBeHidden()
  await expect(page.getByText(/Set a yield so production/)).toBeVisible()
}

async function setYieldAndPackaging(page: Page) {
  await ask(page, 'Set recipe yield for Practice Loaf to 10 units')
  await button(page, 'Review recipe').click()
  await button(page, 'Save change').click()
  const review = page.getByRole('dialog')
  await expect(review).toBeHidden()
  await button(page, 'Edit packaging').click()
  const packaging = page.getByLabel('Packaging name 1')
  await expect(button(page, 'Review recipe')).toBeEnabled()
  await packaging.fill('PKG-0001')
  await packaging.press('Enter')
  await expect(packaging).toHaveValue('Bread bag')
  await button(page, 'Review recipe').click()
  await expect(review).toContainText('Bread bag')
  await expect(review).toContainText('PKG-0001 · 0 units available')
  await button(page, 'Save change').click()
  await expect(review).toBeHidden()
  await expect(button(page, 'View stock for Bread bag PKG-0001')).toBeVisible()
}

async function viewLinkedRecipe(page: Page) {
  await button(page, 'View stock for Wheat flour ING-0001').click()
  await expect(page.getByRole('heading', { name: 'Wheat flour', exact: true })).toBeVisible()
  const trace = page.getByRole('region', { name: 'Material trace' })
  await expect(trace.getByRole('heading', { name: 'Linked recipes' })).toBeVisible()
  await expect(trace).toContainText('Practice Loaf')
  await expect(trace).toContainText('500 g for 10 units')
}

test('recipe codes save as material names and link back to the recipe from stock', async ({ page }) => {
  test.setTimeout(90_000)
  const store = await openStore(undefined, () => new Date('2026-12-15T08:00:00+05:30'))
  const app = buildApp(store, { baseUrl: 'http://127.0.0.1:1', model: 'default' })
  try {
    await app.register(fastifyStatic, { root: resolve('dist') })
    await page.goto(await app.listen({ host: '127.0.0.1', port: 0 }))
    await staff(page)
    await addLoaf(page, '')
    await addIngredient(page)
    await setYieldAndPackaging(page)
    expect(await store.recipes.list()).toContainEqual(expect.objectContaining({
      ingredients: [expect.objectContaining({ name: 'Wheat flour', grams: 500 })],
      packaging: [{ name: 'Bread bag', units: 1 }],
      yieldUnits: 10,
    }))
    await viewLinkedRecipe(page)
  } finally {
    await app.close()
    await store.close()
  }
})
