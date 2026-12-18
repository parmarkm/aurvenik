import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'
import fastifyStatic from '@fastify/static'
import { expect, test, type Page } from '@playwright/test'
import { buildApp } from '../server/app'
import { openStore } from '../server/store'
import { button } from './batch-fixture'
import { openWorkspace } from './workspace'

async function signIn(page: Page, username: string, password: string) {
  await page.getByLabel('Username', { exact: true }).fill(username)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await button(page, 'Sign in').click()
  await expect(button(page, 'Workspaces')).toBeVisible()
}

async function passwordReview(page: Page, password: string) {
  await page.getByLabel('New password', { exact: true }).fill(password)
  await page.getByLabel('Confirm password', { exact: true }).fill(password)
  await button(page, 'Review changes').click()
  await expect(button(page, 'Confirm changes')).toBeVisible()
  const visible = await page.getByRole('dialog').innerText()
  expect(visible.includes(password)).toBe(false)
}

async function confirm(page: Page) {
  await button(page, 'Confirm changes').click()
  await expect(page.getByRole('dialog')).toBeHidden()
}

async function bootstrap(page: Page) {
  await expect(button(page, 'Workspaces')).toHaveCount(0)
  await page.getByLabel('Username', { exact: true }).fill('owner')
  const password = randomUUID()
  await page.getByLabel('New password', { exact: true }).fill(password)
  await page.getByLabel('Confirm password', { exact: true }).fill(password)
  await button(page, 'Create owner account').click()
  await expect(button(page, 'Add Cappuccino')).toBeVisible()
  await openWorkspace(page, 'Staff')
  await expect(button(page, 'Add account')).toBeVisible()
  for (const name of ['Deactivate owner', 'Change role for owner']) {
    await expect(button(page, name)).toHaveCount(0)
  }
}

async function addCashier(page: Page, password: string) {
  await page.setViewportSize({ width: 375, height: 740 })
  await button(page, 'Staff prompt').click()
  await page.getByLabel('Staff instructions').fill('Create cashier sam')
  await button(page, 'Review request').click()
  await expect(page.getByLabel('Username', { exact: true })).toHaveValue('sam')
  const picker = page.getByRole('combobox', { name: 'Role' })
  await expect(picker).toHaveValue('cashier')
  await expect(picker.locator('option')).toHaveText(['Owner', 'Executive Chef', 'Bakery', 'Café', 'Barista'])
  await passwordReview(page, password)
  await confirm(page)
  await expect(button(page, 'Change role for sam')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375)
}

async function changeRoleWithLostReply(page: Page) {
  const attempts: string[] = []
  await page.route('**/api/staff', async route => {
    if (route.request().method() !== 'PUT') return route.continue()
    attempts.push(route.request().postDataJSON().operationId)
    if (attempts.length > 1) return route.continue()
    expect((await route.fetch()).ok()).toBe(true)
    await route.abort()
  })
  await button(page, 'Change role for sam').click()
  await page.getByRole('combobox', { name: 'Role' }).selectOption('chef')
  await button(page, 'Review changes').click()
  expect(attempts).toHaveLength(0)
  await button(page, 'Confirm changes').click()
  await button(page, 'Retry save').click()
  await expect(page.getByRole('dialog')).toBeHidden()
  expect(attempts[0]).toBeTruthy()
  expect(attempts).toEqual([attempts[0], attempts[0]])
  await page.unroute('**/api/staff')
}

async function fillThirdPlace(page: Page) {
  await button(page, 'Add account').click()
  await page.getByLabel('Username', { exact: true }).fill('sam')
  const password = randomUUID()
  await page.getByLabel('New password', { exact: true }).fill(password)
  await page.getByLabel('Confirm password', { exact: true }).fill(password)
  await button(page, 'Review changes').click()
  await expect(page.getByRole('alert')).toContainText('already exists')
  await expect(button(page, 'Confirm changes')).toHaveCount(0)
  await page.getByLabel('Username', { exact: true }).fill('barista')
  await page.getByRole('combobox', { name: 'Role' }).selectOption('cafe')
  await passwordReview(page, randomUUID())
  await confirm(page)
  await expect(button(page, 'Deactivate barista')).toBeVisible()
  await expect(button(page, 'Add account')).toBeDisabled()
  const close = await page.request.get(new URL('/api/closing', page.url()).href)
  expect((await close.json()).accounts).toEqual(['owner', 'barista'])
}

async function checkAccess(page: Page, member: Page) {
  await fillThirdPlace(page)
  await button(page, 'Deactivate sam').click()
  await confirm(page)
  await expect(button(page, 'Reactivate sam')).toBeVisible()
  await expect(button(page, 'Add account')).toBeEnabled()
  await member.reload()
  await expect(button(member, 'Sign in')).toBeVisible()
  await button(page, 'Reactivate sam').click()
  await confirm(page)
  await button(page, 'Reset password for sam').click()
  const password = randomUUID()
  await passwordReview(page, password)
  await confirm(page)
  await signIn(member, 'sam', password)
  await expect(button(member, 'Plan batch')).toBeVisible()
  await expect(button(member, 'Point of sale')).toHaveCount(0)
}

async function checkCounterAccess(member: Page, url: string) {
  await button(member, 'Workspaces').click()
  await expect(button(member, 'Staff')).toHaveCount(0)
  await expect(button(member, 'Inventory management')).toHaveCount(0)
  for (const path of ['/api/staff', '/api/recipes']) {
    expect((await member.request.get(url + path)).status()).toBe(403)
  }
  await button(member, 'Receive products').click()
  await expect(button(member, 'Receive resale product')).toBeEnabled()
  await expect(button(member, 'Receive materials')).toHaveCount(0)
  await expect(button(member, 'Add material')).toHaveCount(0)
  await expect(button(member, 'Plan batch')).toHaveCount(0)
}

test('the owner creates an account on first launch and manages staff through prompts and manual reviews', async ({ browser, page }) => {
  test.setTimeout(90000)
  const store = await openStore()
  const app = buildApp(store)
  const member = await browser.newPage()
  try {
    await app.register(fastifyStatic, { root: resolve('dist') })
    const url = await app.listen({ host: '127.0.0.1', port: 0 })
    await page.goto(url)
    await bootstrap(page)
    const password = randomUUID()
    await addCashier(page, password)
    await member.goto(url)
    await signIn(member, 'sam', password)
    await checkCounterAccess(member, url)
    await changeRoleWithLostReply(page)
    await member.reload()
    await signIn(member, 'sam', password)
    await checkAccess(page, member)
  } finally { await member.close(); await app.close(); await store.close() }
})
