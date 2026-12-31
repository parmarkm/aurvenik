import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'
import fastifyStatic from '@fastify/static'
import { expect, test, type Page } from '@playwright/test'
import { buildApp } from '../server/app'
import { openStore } from '../server/store'
import { button } from './batch-fixture'
import { openWorkspace } from './workspace'

async function createOwner(page: Page) {
  await page.setViewportSize({ width: 320, height: 640 })
  await expect(button(page, 'Create owner account')).toBeVisible()
  await expect(button(page, 'Workspaces')).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
  const password = randomUUID()
  await page.getByLabel('Username').fill('owner')
  await page.getByLabel('New password').fill(password)
  await page.getByLabel('Confirm password').fill(randomUUID())
  await button(page, 'Create owner account').click()
  await expect(page.getByRole('alert')).toHaveText('The passwords must match.')
  await page.getByLabel('Confirm password').fill(password)
  await button(page, 'Create owner account').click()
  await expect(button(page, 'Add Cappuccino')).toBeVisible()
}

async function protectOrder(page: Page) {
  await page.setViewportSize({ width: 1200, height: 820 })
  await button(page, 'Add Cappuccino').click()
  await expect(button(page, 'Remove Cappuccino')).toBeEnabled()
  await button(page, 'Switch account').click()
  await expect(page.getByRole('dialog')).toContainText('Hold, finish or clear the current order')
  await expect(page.getByLabel('Password', { exact: true })).toHaveCount(0)
  await button(page, 'Go back').click()
  await button(page, 'Remove Cappuccino').click()
  await expect(page.getByText('Your order is empty')).toBeVisible()
}

async function addBaker(page: Page) {
  await openWorkspace(page, 'Staff')
  await button(page, 'Add account').click()
  await page.getByLabel('Username', { exact: true }).fill('baker')
  await page.getByRole('combobox', { name: 'Role' }).selectOption('chef')
  const password = randomUUID()
  await page.getByLabel('New password').fill(password)
  await page.getByLabel('Confirm password').fill(password)
  await button(page, 'Review changes').click()
  await button(page, 'Confirm changes').click()
  await expect(page.getByRole('dialog')).toBeHidden()
  return password
}

async function switchToBaker(page: Page, password: string) {
  await page.setViewportSize({ width: 375, height: 740 })
  await button(page, 'Switch account').click()
  const picker = page.getByRole('combobox', { name: 'Account' })
  await expect(picker).toHaveValue('baker')
  await expect(picker.locator('[value="owner"]')).toHaveCount(0)
  await page.getByLabel('Password', { exact: true }).fill(randomUUID())
  await button(page, 'Switch and continue').click()
  await expect(page.getByRole('alert')).toContainText('incorrect')
  const response = await page.request.get(new URL('/staff/session', page.url()).href)
  expect(await response.json()).toMatchObject({ user: { username: 'owner' } })
  await page.getByLabel('Password', { exact: true }).fill(password)
  await button(page, 'Switch and continue').click()
}

async function checkSession(page: Page, second: Page) {
  for (const tab of [page, second]) {
    await expect(button(tab, 'Plan batch')).toBeVisible()
    await expect(button(tab, 'Point of sale')).toHaveCount(0)
    await expect(tab.getByTitle('baker · Bakery')).toBeVisible()
  }
  await button(page, 'Workspaces').click()
  await expect(button(page, 'Staff')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await button(page, 'Sign out').click()
  for (const tab of [page, second]) {
    await expect(button(tab, 'Sign in')).toBeVisible()
    await expect(button(tab, 'Create owner account')).toHaveCount(0)
  }
}

test('first owner creates a bakery account and switches the entire counter after password verification', async ({ page, context }) => {
  test.setTimeout(90_000)
  const store = await openStore()
  const app = buildApp(store)
  const second = await context.newPage()
  try {
    await app.register(fastifyStatic, { root: resolve('dist') })
    const url = await app.listen({ host: '127.0.0.1', port: 0 })
    await page.goto(url)
    await createOwner(page)
    await protectOrder(page)
    const password = await addBaker(page)
    await second.goto(url)
    await expect(button(second, 'Point of sale')).toBeVisible()
    await switchToBaker(page, password)
    await checkSession(page, second)
  } finally {
    // The two tabs can still have idle or speculative connections after sign-out.
    await Promise.all([page.close(), second.close()])
    app.server.closeAllConnections()
    await app.close()
    await store.close()
  }
})

test('remote setup shows instructions without collecting credentials or admitting anonymous sessions', async ({ page }) => {
  let localOnly = true
  await page.route('**/staff/session', route => route.fulfill({
    json: localOnly ? { required: true, setupRequired: true, setupLocalOnly: true } : { required: false },
  }))
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Owner setup required' })).toBeVisible()
  await expect(page.getByLabel('Username')).toHaveCount(0)
  await expect(button(page, 'Workspaces')).toHaveCount(0)
  localOnly = false
  await button(page, 'Check again').click()
  await expect(button(page, 'Sign in')).toBeVisible()
  await expect(button(page, 'Workspaces')).toHaveCount(0)
})
