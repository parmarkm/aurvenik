import { resolve } from 'node:path'
import fastifyStatic from '@fastify/static'
import { expect, test, type Page } from '@playwright/test'
import { buildApp } from '../server/app'
import { openStore } from '../server/store'
import { button } from './batch-fixture'
import { fillAccount } from './books-fixture'
import { staff } from './practice-day/setup'
import { prepareSites } from './sites-fixture'
import { openWorkspace } from './workspace'

async function cancelReview(page: Page) {
  await openWorkspace(page, 'Books')
  await fillAccount(page, '1100', 'Private deposit', 'asset')
  await button(page, 'Review changes').press('Enter')
  await expect(button(page, 'Confirm changes')).toBeVisible()
  await button(page, 'Switch account').click()
  await expect(page.getByRole('dialog')).toContainText('Save or discard your Books changes before switching accounts.')
  await button(page, 'Go back').click()
  await button(page, 'Cancel').click()
}

async function checkSwitch(page: Page, cashier: { username: string; password: string }) {
  await button(page, 'Switch account').click()
  await page.getByRole('combobox', { name: 'Account' }).selectOption(cashier.username)
  await page.getByLabel('Password', { exact: true }).fill(cashier.password)
  await button(page, 'Switch and continue').click()
  await expect(button(page, 'Add Cappuccino')).toBeVisible()
  await expect(page.getByText('Private deposit')).toHaveCount(0)
  await button(page, 'Workspaces').click()
  await expect(button(page, 'Books')).toHaveCount(0)
  const session = await page.request.get(new URL('/staff/session', page.url()).href)
  const { user, context } = await session.json()
  expect(user.username).toBe(cashier.username)
  const headers = { 'X-Aurvenik-Session': context }
  const endpoint = new URL('/api/company/books', page.url()).href
  expect((await page.request.get(endpoint, { headers })).status()).toBe(403)
  expect((await page.request.put(endpoint, { headers, data: {} })).status()).toBe(403)
}

test('ACC-001 a pending book approval cannot transfer to a barista', async ({ page }) => {
  test.setTimeout(90_000)
  const store = await openStore()
  const app = buildApp(store)
  try {
    await app.register(fastifyStatic, { root: resolve('dist') })
    await page.goto(await app.listen({ host: '127.0.0.1', port: 0 }))
    const { cashier } = await staff(page)
    await prepareSites(store)
    await cancelReview(page)
    await checkSwitch(page, cashier)
    expect((await store.company.books()).entries).toEqual([])
  } finally {
    await app.close()
    await store.close()
  }
})
