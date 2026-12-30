import { stockCoffee, payReviewed } from './cleared-sale'
import { randomUUID, scryptSync } from 'node:crypto'
import { resolve } from 'node:path'
import fastifyStatic from '@fastify/static'
import { expect, test, type Page } from '@playwright/test'
import { buildApp } from '../server/app'
import { openStore } from '../server/store'
import { button } from './batch-fixture'
import { ask, login } from './practice-day/setup'
import { openWorkspace } from './workspace'

const password = randomUUID()
const salt = Buffer.alloc(16, 12)
const verifier = salt.toString('hex') + ':' + scryptSync(password, salt, 64).toString('hex')

async function manual(page: Page) {
  await openWorkspace(page, 'Activity log')
  await expect(page.getByText('Cash sale')).toBeVisible()
  const search = page.getByLabel('Search activity')
  await search.fill('batch #4')
  await search.press('Enter')
  await expect(page.getByText('No changes match this search.')).toBeVisible()
  await page.route('**/api/activity?*', route => route.abort(), { times: 1 })
  await button(page, 'Clear').click()
  await expect(page.getByRole('alert')).toBeVisible()
  await button(page, 'Try again').click()
  await expect(page.getByText('Cash sale')).toBeVisible()
}

async function prompted(page: Page) {
  await page.setViewportSize({ width: 375, height: 740 })
  await ask(page, 'Show activity for receipt 1')
  await expect(page.getByLabel('Search activity')).toHaveValue('receipt #1')
  await expect(page.getByText('Cash sale')).toBeVisible()
  await expect(page.getByText(/Receipt #1 · ₹120.00/)).toBeVisible()
  const records = page.getByRole('listitem')
  await expect(records.filter({ hasText: 'Materials used' })).toHaveCount(1)
  await records.filter({ hasText: 'Cash sale' }).getByText('Related records').click()
  await expect(button(page, 'Receipt #1')).toBeVisible()
  await expect(button(page, 'Same transaction')).toBeVisible()
  expect(await page.locator('.activity').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
  await button(page, 'Receipt #1').click()
  await expect(page.getByLabel('Search activity')).toHaveValue('Receipt #1')
}

test('an owner can follow receipts manually and by local prompt, even while inference is offline', async ({ page }) => {
  test.setTimeout(90_000)
  const store = await openStore()
  const app = buildApp(store, { baseUrl: 'http://127.0.0.1:1', model: 'default' }, undefined, {
    secure: false, accounts: [{ username: 'owner', role: 'admin', verifier }, { username: 'cashier', role: 'cashier', verifier }],
  })
  try {
    await stockCoffee(store)
    await payReviewed(store, { operationId: randomUUID(), service: 'Dine in', items: [{ productId: 'coffee', quantity: 1 }] })
    await app.register(fastifyStatic, { root: resolve('dist') })
    await page.goto(await app.listen({ host: '127.0.0.1', port: 0 }))
    await login(page, { username: 'cashier', password })
    await button(page, 'Workspaces').click()
    await expect(button(page, 'Activity log')).toHaveCount(0)
    await page.keyboard.press('Escape')
    await button(page, 'Sign out').click()
    await login(page, { username: 'owner', password })
    await manual(page)
    await prompted(page)
  } finally { await app.close(); await store.close() }
})
