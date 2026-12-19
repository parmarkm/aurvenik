import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'
import fastifyStatic from '@fastify/static'
import { expect, test, type Page } from '@playwright/test'
import Fastify from 'fastify'
import { openStore } from '../server/store'
import { button } from './batch-fixture'
import { buildSignedInApp } from './fixture-app'
import { ask } from './practice-day/setup'
import { openWorkspace } from './workspace'

const prompt = 'Generate a recipe for Butter Croissant for 6 units'
const ingredients = [{ name: 'Wheat flour', grams: 300 }, { name: 'Butter', grams: 100 }]
type Request = { model: string; messages: { content: string }[] }
type Store = Awaited<ReturnType<typeof openStore>>

function modelEndpoint() {
  const requests: Request[] = []
  const api = Fastify()
  api.get('/model/info', () => ({ data: [{ model_name: 'other' }, { model_name: 'default' }] }))
  api.post<{ Body: Request }>('/v1/chat/completions', ({ body }) => {
    requests.push(body)
    const [system, user] = body.messages
    const answer = system.content.includes('one recipe request')
      ? { action: 'create', product: 'Butter Croissant', ingredients }
      : { operation: user.content === prompt ? 'recipe' : 'sales.today' }
    return { choices: [{ message: { content: JSON.stringify(answer) } }] }
  })
  return { api, requests }
}

async function configure(page: Page, url: string) {
  await openWorkspace(page, 'Settings')
  await button(page, 'AI').click()
  await page.getByLabel('Port', { exact: true }).fill(new URL(url).port)
  await button(page, 'Test connection').click()
  await button(page, 'Test model').click()
  await expect(page.getByText('Model passed the sample sales question.')).toBeVisible()
  await page.getByRole('switch', { name: 'Enable AI' }).click()
  await button(page, 'Save changes').click()
  await expect(page.getByText('Changes saved')).toBeVisible()
}

async function createRecipe(page: Page, store: Store) {
  await ask(page, prompt)
  await expect(page.getByLabel('Finished units per recipe')).toHaveValue('6')
  await button(page, 'Review recipe').click()
  expect((await store.recipes.list()).some(row => row.productId === 'croissant')).toBe(false)
  await button(page, 'Save recipe').click()
  await expect(page.getByText('Recipe saved.')).toBeVisible()
  expect(await store.recipes.list()).toContainEqual(expect.objectContaining({ productId: 'croissant', yieldUnits: 6 }))
}

async function planTwoRecipes(page: Page, store: Store) {
  await button(page, 'Plan batch').click()
  await expect(page.getByLabel('Menu item', { exact: true })).toHaveValue('croissant')
  await expect(page.getByLabel('Packets')).toHaveValue('6')
  await button(page, 'Add one recipe').click()
  await expect(page.getByLabel('Packets')).toHaveValue('12')
  await page.getByLabel('Expiry after (days)').fill('2')
  await button(page, 'Review plan').click()
  await button(page, 'Save plan').click()
  await button(page, 'View Plan #0001').click()
  expect((await store.inventory.read()).movements.some(row => row.type === 'use')).toBe(false)
}

async function startAndVerify(page: Page, store: Store) {
  await page.getByLabel('Expected ready time (IST)').fill('2026-12-19T15:00')
  await button(page, 'Start production').click()
  await expect(page.getByLabel('Production status')).toContainText('In progress')
  await button(page, 'Done').click()
  const { balances } = await store.inventory.read()
  for (const { name, grams } of ingredients) {
    expect(balances).toContainEqual(expect.objectContaining({ name, used: 2 * grams, available: 1000 - 2 * grams }))
  }
}

async function verifyLocalLookup(page: Page, requests: Request[]) {
  await ask(page, 'Show recipe for Cappuccino')
  await expect(page.getByRole('region', { name: 'Cappuccino ingredients' })).toBeVisible()
  await expect(button(page, 'Plan batch')).toHaveCount(0)
  expect(requests.map(r => r.model)).toEqual(['default', 'default', 'default'])
  expect(requests.slice(1).map(r => r.messages[1].content)).toEqual([prompt, prompt])
}

test('a tested default model proposes a recipe and only starting its two mixes consumes stock', async ({ page }) => {
  test.setTimeout(60_000)
  page.setDefaultTimeout(10_000)
  const { api, requests } = modelEndpoint()
  const store = await openStore(undefined, () => new Date('2026-12-19T09:00:00+05:30'), true)
  const app = buildSignedInApp(store)
  try {
    for (const { name } of ingredients) {
      await store.materials.receive({ operationId: randomUUID(), kind: 'ingredient', name, quantity: 1000 }, 'baker')
    }
    await app.register(fastifyStatic, { root: resolve('dist') })
    await page.goto(await app.listen({ host: '127.0.0.1', port: 0 }))
    await configure(page, await api.listen({ host: '127.0.0.1', port: 0 }))
    await createRecipe(page, store)
    await planTwoRecipes(page, store)
    await startAndVerify(page, store)
    await verifyLocalLookup(page, requests)
  } finally {
    await Promise.all([app.close(), api.close(), store.close()])
  }
})
