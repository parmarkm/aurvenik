import { randomUUID, scryptSync } from 'node:crypto'
import { resolve } from 'node:path'
import fastifyStatic from '@fastify/static'
import { expect, test, type Page } from '@playwright/test'
import { buildApp } from '../server/app'
import { openBakeryFixture } from './bakery-store'
import { button, draft, ingredients, setup } from './batch-fixture'
import { openWorkspace } from './workspace'

const password = 'test-only-movement-password'

async function startShift() {
  const store = await openBakeryFixture(undefined, () => new Date('2026-12-13T09:00:00Z'))
  const salt = Buffer.alloc(16, 3)
  const verifier = salt.toString('hex') + ':' + scryptSync(password, salt, 64).toString('hex')
  const app = buildApp(store, { baseUrl: 'http://127.0.0.1:4000', catalog: 'info', model: 'default' }, undefined, {
    secure: false,
    accounts: [{ username: 'chef', role: 'chef', verifier }, { username: 'counter', role: 'cashier', verifier }],
  })
  const batch = await store.batches.save({
    productId: 'bread', operationId: randomUUID(), menuRevision: 0, recipeRevision: 1,
    quantity: 10, days: 7, manufactured: '2026-12-13',
  })
  await store.batches.complete(batch.number, 10)
  await app.register(fastifyStatic, { root: resolve('dist') })
  return { app, store }
}

async function ask(page: Page, username: string, text: string) {
  await page.getByLabel('Username').fill(username)
  await page.getByLabel('Password').fill(password)
  await button(page, 'Sign in').click()
  if (username === 'chef') await openWorkspace(page, 'Recipes')
  await button(page, 'Ask AI').click()
  await page.getByLabel('AI request').fill(text)
  await button(page, 'Ask').click()
}

async function correctDispatch(page: Page) {
  await ask(page, 'chef', 'Dispatch 7 units from batch 1')
  const units = page.getByLabel('Units sent to outlet')
  await expect(units).toHaveValue('7')
  await units.fill('11')
  await expect(button(page, 'Confirm dispatch')).toBeDisabled()
  await units.fill('6')
}

test('separate staff review dispatch and receipt prompts with the model offline', async ({ page }) => {
  test.setTimeout(90000)
  const { app, store } = await startShift()
  try {
    await page.goto(await app.listen({ host: '127.0.0.1', port: 0 }))
    await correctDispatch(page)
    expect((await store.stock.read()).bread.bakery).toBe(10)
    await button(page, 'Confirm dispatch').click()
    await expect(page.getByRole('dialog')).toContainText('4 in bakery · 6 in transit · 0 received at outlet')
    await expect(page.getByLabel('Units sent to outlet')).toHaveValue('')
    await button(page, 'Done').click()
    await button(page, 'Sign out').click()
    await ask(page, 'counter', 'Receive 6 units from batch 1')
    await expect(page.getByLabel('Units received at outlet')).toHaveValue('6')
    expect((await store.stock.read()).bread.outlet).toBe(0)
    await button(page, 'Confirm outlet receipt').click()
    await expect(page.getByRole('dialog')).toContainText('6 available to sell at outlet')
    expect((await store.stock.read()).bread).toMatchObject({ bakery: 4, outlet: 6 })
  } finally { await app.close(); await store.close() }
})

test('a cashier can request stock by prompt but cannot dispatch it', async ({ page }) => {
  const { book } = await setup(page)
  book.plans.push({
    ...draft, operationId: randomUUID(), number: 1, name: 'Sourdough Loaf', ingredients, expiry: '2027-01-05',
    output: { quantity: 10, manufactured: draft.manufactured, expiry: '2027-01-05' },
  })
  await page.route('**/staff/session', route => route.fulfill({
    json: { required: true, user: { username: 'cashier', role: 'cashier' } },
  }))
  await page.reload()
  await openWorkspace(page, 'Receive products')
  await button(page, 'Batch AI').click()
  const prompt = page.getByLabel('Batch instructions')
  await prompt.fill('Dispatch 7 units from batch 1')
  await button(page, 'Review suggestion').click()
  await expect(page.getByRole('alert')).toContainText('Only bakery dispatch staff')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await prompt.fill('Request 7 units from bakery batch 1')
  await button(page, 'Review suggestion').click()
  await expect(button(page, 'Requests')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByLabel('Units to request from bakery')).toHaveValue('7')
  await button(page, 'Transfers').click()
  await expect(page.getByLabel('Units sent to outlet')).toHaveCount(0)
})

test('a premature dispatch prompt explains the missing output without opening a production form', async ({ page }) => {
  const { book } = await setup(page)
  book.plans.push({
    ...draft, operationId: randomUUID(), number: 1, name: 'Sourdough Loaf', ingredients, expiry: '2027-01-05',
  })
  await button(page, 'Refresh batches').click()
  await expect(button(page, 'View Plan #0001')).toBeVisible()
  await button(page, 'Batch AI').click()
  await page.getByLabel('Batch instructions').fill('Dispatch 7 units from batch 1')
  await button(page, 'Review suggestion').click()
  await expect(page.getByRole('alert')).toContainText('confirm actual output')
  await expect(page.getByRole('dialog')).toHaveCount(0)
})
