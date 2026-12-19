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

const ingredients = [{ name: 'Wheat flour', grams: 300 }, { name: 'Butter', grams: 100 }]
const prompt = 'Show production advice for Butter Croissant with a sales target of 14'
type Store = Awaited<ReturnType<typeof openStore>>

async function bakery() {
  const store = await openStore(undefined, () => new Date('2026-12-19T09:00:00+05:30'), true)
  await store.recipes.save({ productId: 'croissant', operationId: randomUUID(), menuRevision: 0, revision: 0,
    change: { action: 'create', yieldUnits: 6, ingredients } })
  for (const { name, grams } of ingredients) {
    await store.materials.receive({ operationId: randomUUID(), kind: 'ingredient', name, quantity: 2 * grams }, 'chef')
  }
  return store
}

async function serve(page: Page, store: Store, baseUrl?: string) {
  const app = buildSignedInApp(store, baseUrl ? { baseUrl, model: 'default', catalog: 'info', requiresKey: false } : undefined)
  await app.register(fastifyStatic, { root: resolve('dist') })
  await page.goto(await app.listen({ host: '127.0.0.1', port: 0 }))
  return app
}

async function checkProjection(page: Page) {
  await expect(page.getByLabel('Sales target today')).toHaveValue('14')
  const details = page.getByLabel('Butter Croissant production advice')
  await expect(details).toContainText('3 × 6 = 18')
  await expect(details).toContainText('Draft 12')
  await expect(details).toContainText('Wheat flour · 300 g short')
  await expect(details).toContainText('Butter · 100 g short')
}

async function enterDraft(page: Page) {
  await button(page, 'Draft batch').click()
  await expect(page.getByLabel('Menu item', { exact: true })).toHaveValue('croissant')
  await expect(page.getByLabel('Packets')).toHaveValue('12')
  await expect(page.getByLabel('Expiry after (days)')).toHaveValue('')
  await page.getByLabel('Expiry after (days)').fill('2')
}

test('manual targets work without AI and a new receipt invalidates a draft', async ({ page }) => {
  const store = await bakery()
  const app = await serve(page, store)
  try {
    await openWorkspace(page, 'Batches')
    await button(page, 'Production advice').click()
    await button(page, 'Advice for Butter Croissant').click()
    await page.getByLabel('Sales target today').fill('14')
    await button(page, 'Recalculate').click()
    await checkProjection(page)
    await expect(button(page, 'Ask AI to prioritise')).toHaveCount(0)
    await enterDraft(page)
    await store.materials.receive({ operationId: randomUUID(), kind: 'ingredient', name: 'Butter', quantity: 100 }, 'chef')
    await button(page, 'Review plan').click()
    await expect(page.getByText(/Close this draft and reopen/)).toBeVisible()
    await expect(button(page, 'Save plan')).toHaveCount(0)
    expect((await store.batches.read()).plans).toEqual([])
  } finally { await app.close(); await store.close() }
})

async function checkCoffee(page: Page) {
  await button(page, 'Batch AI').click()
  await page.getByLabel('Batch instructions').fill('Show production advice for Cappuccino with a sales target of 4')
  await button(page, 'Review suggestion').click()
  const detail = page.getByLabel('Cappuccino production advice')
  await expect(detail).toContainText('Café')
  await expect(detail).toContainText('Coffee beans · 72 g short')
  await expect(detail).toContainText('Milk · 480 g short')
  await expect(button(page, 'Draft batch')).toHaveCount(0)
  await expect(page.getByRole('dialog')).toBeVisible()
}

async function reviewAndSave(page: Page, store: Store) {
  await ask(page, prompt)
  await checkProjection(page)
  await button(page, 'Ask AI to prioritise').click()
  await expect(page.getByText('AI priorities', { exact: true })).toBeVisible()
  await enterDraft(page)
  await button(page, 'Review plan').click()
  expect((await store.batches.read()).plans).toEqual([])
  await button(page, 'Save plan').click()
  await expect(button(page, 'View Plan #0001')).toBeVisible()
  expect((await store.batches.read()).plans).toMatchObject([{ productId: 'croissant', recipeRuns: 2, quantity: 12 }])
  expect((await store.inventory.read()).movements.some(row => row.type === 'use')).toBe(false)
}

test('global and batch prompts stay local until an explicit review, and a café drink has no batch', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 760 })
  const store = await bakery()
  const calls: unknown[] = []
  const provider = Fastify()
  provider.get('/model/info', () => ({ data: [{ model_name: 'default' }] }))
  provider.post('/v1/chat/completions', request => {
    calls.push(request.body)
    const content = JSON.stringify({ priorities: ['shortage', 'surplus'] })
    return { choices: [{ message: { content } }] }
  })
  const app = await serve(page, store, await provider.listen({ host: '127.0.0.1', port: 0 }))
  try {
    await reviewAndSave(page, store)
    await checkCoffee(page)
    expect(calls).toMatchObject([{ model: 'default' }])
    expect(JSON.stringify(calls)).not.toMatch(/butter|croissant|wheat flour|cappuccino/i)
  } finally { await app.close(); await provider.close(); await store.close() }
})
