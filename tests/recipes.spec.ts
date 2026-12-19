import { openWorkspace } from './workspace'
import { expect, test, type Page } from '@playwright/test'
import { catalog } from '../shared/catalog'
import { recipeEditSchema, type Recipe, type RecipeEdit } from '../shared/recipes'
import { defaultSettings } from '../shared/settings'

const cake = { productId: 'pineapple', revision: 1 }
const egg = { id: 'egg', name: 'Egg', grams: 250 }
const line = { action: 'set', ingredientId: 'egg', expectedGrams: 250, grams: 300 }
const update = { ...cake, menuRevision: 5, change: line }
const prompt = 'Change pineapple cake recipe, change egg qty from 250g to 300g'

function button(page: Page, name: string) {
  return page.getByRole('button', { name, exact: true })
}

function result({ change, productId, revision }: RecipeEdit): Recipe {
  if (change.action === 'packaging') return { productId, revision: revision + 1, ingredients: [egg], packaging: change.packaging }
  if (change.action === 'yield') return { productId, revision: revision + 1, ingredients: [egg], yieldUnits: change.units }
  const ingredients = change.action === 'set' ? [{ ...egg, grams: change.grams }] :
    change.ingredients.map((item, i) => ({ ...item, id: String(i) }))
  return { productId, revision: revision + 1, ingredients, yieldUnits: change.action === 'create' ? change.yieldUnits : undefined }
}

async function setup(page: Page, loseReply = false) {
  const writes: RecipeEdit[] = []
  const ai = { ...defaultSettings.ai, enabled: true, model: 'default', catalog: 'info' }
  const menu = { revision: 5, products: catalog.map(item => ({ ...item, active: true })) }
  const initial = { ...cake, ingredients: [egg] }
  await page.route('**/api/menu', route => route.fulfill({ json: menu }))
  await page.route('**/api/settings', route => route.fulfill({ json: { ...defaultSettings, ai } }))
  await page.route('**/api/recipes', route => {
    if (route.request().method() === 'GET') {
      return route.fulfill({ json: [writes.length ? result(writes[0]) : initial] })
    }
    expect(route.request().method()).toBe('PUT')
    const edit = recipeEditSchema.parse(route.request().postDataJSON())
    writes.push(edit)
    if (loseReply && writes.length === 1) return route.abort()
    return route.fulfill({ json: result(edit) })
  })
  await page.goto('/')
  await openWorkspace(page, 'Recipes')
  await expect(button(page, 'Edit Egg')).toBeVisible()
  return writes
}

async function ask(page: Page, text: string) {
  await button(page, 'Recipe AI').click()
  await page.getByLabel('Recipe instructions').fill(text)
  await button(page, 'Review suggestion').click()
}

for (const ai of [true, false]) {
  test((ai ? 'AI' : 'Manual') + ' weight correction requires approval and retries the exact edit', async ({ page }) => {
    const writes = await setup(page, true)
    await page.route('**/api/assistant/recipe', route => {
      expect(route.request().postDataJSON()).toEqual({ prompt })
      return route.fulfill({ json: update })
    })
    if (ai) await ask(page, prompt)
    else {
      await button(page, 'Edit Egg').click()
      await page.getByLabel('New weight (g)').fill('300')
    }
    await button(page, 'Review recipe').click()
    const review = page.getByRole('dialog')
    await expect(review).toContainText('250 g')
    await expect(review).toContainText('300 g')
    expect(writes).toHaveLength(0)
    await button(page, 'Save change').click()
    await button(page, 'Retry save').click()
    await expect(page.getByText('Recipe saved.')).toBeVisible()
    expect(writes[0]).toMatchObject(update)
    expect(writes).toEqual([writes[0], writes[0]])
  })
}

const ingredients = [{ name: 'Flour', grams: 100 }, { name: 'Butter', grams: 50 }]
const create = { productId: 'croissant', revision: 0, menuRevision: 5, change: { action: 'create', ingredients } }

test('a generated recipe can be corrected and reviewed on mobile before saving', async ({ page }) => {
  await page.setViewportSize({ width: 365, height: 740 })
  const writes = await setup(page)
  const proposal = { ...create, change: { ...create.change, yieldUnits: 6 } }
  await page.route('**/api/assistant/recipe', route => route.fulfill({ json: proposal }))
  await ask(page, 'Generate ingredients for Butter Croissant recipe for 6 units')
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('Unverified AI suggestion')
  await expect(dialog.getByLabel('Finished units per recipe')).toHaveValue('6')
  await dialog.getByLabel('Grams 1').fill('120')
  await button(page, 'Review recipe').click()
  await expect(dialog).toContainText('120 g')
  expect(writes).toHaveLength(0)
  await button(page, 'Save recipe').click()
  await expect(page.getByText('Recipe saved.')).toBeVisible()
  expect(writes[0]).toMatchObject({ ...create, change: {
    action: 'create', yieldUnits: 6, ingredients: [{ name: 'Flour', grams: 120 }, ingredients[1]],
  } })
})

test('manual creation works during an outage and validates every line', async ({ page }) => {
  const writes = await setup(page)
  await page.route('**/api/assistant/recipe', route => route.fulfill({ status: 503, json: { message: 'AI offline' } }))
  await ask(page, 'Generate ingredients for Butter Croissant recipe')
  await expect(page.getByRole('alert')).toContainText('AI offline')
  await button(page, 'Butter Croissant recipe').click()
  await button(page, 'Create recipe').click()
  await page.getByLabel('Ingredient 1', { exact: true }).fill('Flour')
  await page.getByLabel('Grams 1').fill('100')
  await button(page, 'Add ingredient').click()
  await page.getByLabel('Ingredient 2', { exact: true }).fill('Butter')
  await page.getByLabel('Grams 2').fill('0.5')
  await button(page, 'Review recipe').click()
  await expect(page.getByRole('alert')).toContainText('whole grams')
  await page.getByLabel('Grams 2').fill('50')
  await button(page, 'Review recipe').click()
  await button(page, 'Save recipe').click()
  await expect(page.getByText('Recipe saved.')).toBeVisible()
  expect(writes[0]).toMatchObject(create)
})

test('a stale AI proposal cannot open an editor', async ({ page }) => {
  const writes = await setup(page)
  await page.route('**/api/assistant/recipe', route => route.fulfill({ json: { ...update, revision: 2 } }))
  await ask(page, prompt)
  await expect(page.getByRole('alert')).toContainText('Refresh recipes')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(writes).toHaveLength(0)
})

test('an AI reply arriving after a mobile menu change cannot reopen the old recipe', async ({ page }) => {
  await page.setViewportSize({ width: 365, height: 740 })
  const writes = await setup(page)
  let release!: () => void
  const delay = new Promise<void>(resolve => { release = resolve })
  const response = page.waitForResponse('**/api/assistant/recipe')
  await page.route('**/api/assistant/recipe', async route => {
    await delay
    return route.fulfill({ json: update })
  })
  await ask(page, prompt)
  await page.getByLabel('Menu item', { exact: true }).selectOption('croissant')
  await expect(button(page, 'Create recipe')).toBeVisible()
  release()
  await (await response).finished()
  await button(page, 'Create recipe').click()
  await expect(page.getByRole('dialog')).toContainText('Butter Croissant')
  await button(page, 'Cancel').click()
  expect(writes).toHaveLength(0)
})

for (const ai of [true, false]) {
  test((ai ? 'prompt' : 'manual') + ' yield uses the same reviewed recipe edit', async ({ page }) => {
    const writes = await setup(page)
    if (ai) {
      await page.route('**/api/assistant/recipe', route => route.fulfill({
        json: { ...cake, menuRevision: 5, change: { action: 'yield', units: 8 } },
      }))
      await ask(page, 'Set recipe yield for Pineapple Cake to 8 units')
    } else {
      await page.route('**/api/settings', route => route.fulfill({ json: defaultSettings }))
      await page.reload()
      await openWorkspace(page, 'Recipes')
      await button(page, 'Set recipe yield').click()
      await page.getByLabel('Finished units per recipe').fill('8')
    }
    await expect(page.getByLabel('Finished units per recipe')).toHaveValue('8')
    await button(page, 'Review recipe').click()
    await expect(page.getByRole('dialog')).toContainText('8 finished units')
    expect(writes).toHaveLength(0)
    await button(page, 'Save change').click()
    await expect(page.getByText('8 units', { exact: true })).toBeVisible()
    expect(writes[0]).toMatchObject({ ...cake, menuRevision: 5, change: { action: 'yield', units: 8 } })
  })
}
