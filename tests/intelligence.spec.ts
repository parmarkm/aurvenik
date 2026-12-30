import { approveRecipe, payReviewed } from './cleared-sale'
import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'
import fastifyStatic from '@fastify/static'
import { expect, test, type Page } from '@playwright/test'
import { openStore } from '../server/store'
import { button } from './batch-fixture'
import { buildSignedInApp } from './fixture-app'
import { ask } from './practice-day/setup'
import { openWorkspace } from './workspace'

const card = (page: Page) => page.getByRole('region', { name: 'Production and materials checks' })
const toggle = (page: Page) => button(page, 'Background intelligence')

async function setup(page: Page, assistant = false) {
  let now = new Date('2026-12-17T06:00:00Z')
  const store = await openStore(undefined, () => now, true)
  const model = { model: 'default', baseUrl: 'http://127.0.0.1:1', catalog: 'info' as const, requiresKey: false }
  const app = buildSignedInApp(store, assistant ? model : undefined)
  for (const [name, quantity] of [['Coffee beans', 72], ['Milk', 480]] as const) {
    await store.materials.receive({ kind: 'ingredient', name, quantity, operationId: randomUUID() }, 'chef')
  }
  await approveRecipe(store, 'coffee')
  const items = [{ productId: 'coffee', quantity: 4 }]
  await payReviewed(store, { operationId: randomUUID(), service: 'Dine in', items })
  now = new Date('2026-12-18T06:00:00Z')
  const { code } = (await store.materialCatalog.read()).find(item => item.name === 'Wheat flour')!
  await store.materialCatalog.update({ operationId: randomUUID(), version: 0, code, reorderLevel: 500 }, 'chef')
  await app.register(fastifyStatic, { root: resolve('dist') })
  const url = await app.listen({ host: '127.0.0.1', port: 0 })
  await expect.poll(() => store.intelligence.latest()).toBeDefined()
  await page.goto(url)
  return { close: async () => { await app.close(); await store.close() }, store }
}

async function openBrief(page: Page) {
  await openWorkspace(page, 'Dashboard')
  await toggle(page).click()
  await expect(card(page)).toContainText('Materials short')
  await expect(card(page)).toContainText('Next check')
}

test('a server check before the first page reaches both workspaces with AI off and preserves the POS cart', async ({ page }) => {
  const { close, store } = await setup(page)
  try {
    await expect(toggle(page)).toHaveCount(0)
    await button(page, 'Add Masala Chai').click()
    await openBrief(page)
    await button(page, 'Review production for Cappuccino').click()
    await expect(page.getByLabel('Cappuccino production advice')).toContainText('Coffee beans · 72 g short')
    await page.keyboard.press('Escape')
    await openBrief(page)
    await button(page, 'Review stock for Wheat flour').click()
    await expect(button(page, 'Forecast for Wheat flour')).toHaveAttribute('aria-expanded', 'true')
    await button(page, 'Point of sale').click()
    await expect(button(page, 'Increase Masala Chai')).toBeVisible()
    expect((await store.today()).count).toBe(0)
    expect((await store.batches.read()).plans).toEqual([])
  } finally { await close() }
})

test('prompt opens the mobile brief during a model outage and failed refresh labels the previous report', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  const { close } = await setup(page, true)
  try {
    await ask(page, 'Show background intelligence')
    await expect(toggle(page)).toHaveAttribute('aria-expanded', 'true')
    await expect(card(page)).toContainText('Cappuccino')
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360)
    await page.route('**/api/intelligence', route => route.abort(), { times: 1 })
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
    await expect(card(page)).toContainText('Previous report')
    await button(page, 'Refresh intelligence').click()
    await expect(card(page)).not.toContainText('Previous report')
  } finally { await close() }
})
