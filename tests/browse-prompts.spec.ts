import { stockCoffee, payReviewed } from './cleared-sale'
import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'
import fastifyStatic from '@fastify/static'
import { expect, test, type Page } from '@playwright/test'
import { buildSignedInApp as buildApp } from './fixture-app'
import { openStore } from '../server/store'
import { button } from './batch-fixture'

async function ask(page: Page, prompt: string) {
  await button(page, 'Ask AI').click()
  await page.getByLabel('AI request').fill(prompt)
  await button(page, 'Ask').click()
}

async function menu(page: Page) {
  await ask(page, 'Show archived menu items')
  await expect(button(page, 'Archived')).toHaveAttribute('aria-pressed', 'true')
  await expect(button(page, 'Edit Masala Chai')).toBeVisible()
  await expect(button(page, 'Edit Cappuccino')).toHaveCount(0)
  await button(page, 'Edit with AI').click()
  await page.getByLabel('Menu instructions').fill('Find menu items for Cappuccino')
  await button(page, 'Review change').click()
  await expect(page.getByLabel('Find menu items')).toHaveValue('Cappuccino')
  await expect(button(page, 'Edit Cappuccino')).toBeVisible()
}

async function recipe(page: Page) {
  await ask(page, 'Show recipe for Sourdough Loaf')
  await expect(page.getByRole('region', { name: 'Sourdough Loaf ingredients' })).toContainText('Wheat flour')
  await button(page, 'Recipe AI').click()
  const instructions = page.getByLabel('Recipe instructions')
  await instructions.fill('Show recipe for Cake')
  await button(page, 'Review suggestion').click()
  await expect(page.getByRole('alert')).toContainText('full name')
  await instructions.fill('Show ingredients for Pineapple Cake')
  await button(page, 'Review suggestion').click()
  await expect(page.getByRole('region', { name: 'Pineapple Cake ingredients' })).toContainText('Egg')
}

async function sales(page: Page) {
  await ask(page, 'Show average order value today')
  await expect(page.getByRole('status')).toContainText('₹180')
  await button(page, 'Products').click()
  await expect(page.getByLabel('Search sold products')).toBeVisible()
  await ask(page, 'List today’s receipts')
  await expect(page.getByLabel('Find receipt by number')).toBeVisible()
  await expect(page.getByTestId('daily-total')).toHaveText('₹360')
}

test('read prompts open the same menu, recipe and sales views with inference offline', async ({ page }) => {
  test.setTimeout(60_000)
  const store = await openStore()
  const app = buildApp(store, { baseUrl: 'http://127.0.0.1:4000', model: 'default' })
  try {
    const chai = (await store.menu.read()).products.find(item => item.id === 'chai')!
    await store.menu.save({ operationId: randomUUID(), revision: 0, product: { ...chai, active: false } })
    await stockCoffee(store)
    for (const quantity of [1, 2]) {
      await payReviewed(store, { operationId: randomUUID(), service: 'Dine in', menuRevision: 1, items: [{ productId: 'coffee', quantity }] })
    }
    await app.register(fastifyStatic, { root: resolve('dist') })
    await page.goto(await app.listen({ host: '127.0.0.1', port: 0 }))
    await menu(page)
    await recipe(page)
    await sales(page)
    expect((await store.menu.read()).revision).toEqual(1)
    expect((await store.today()).count).toEqual(2)
    expect((await store.recipes.list()).every(item => item.revision === 1)).toBe(true)
  } finally { await app.close(); await store.close() }
})
