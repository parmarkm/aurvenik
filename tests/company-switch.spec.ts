import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'
import fastifyStatic from '@fastify/static'
import { expect, test, type Page } from '@playwright/test'
import { buildApp } from '../server/app'
import { openStore } from '../server/store'
import { button } from './batch-fixture'
import { createOwner } from './practice-day/setup'
import { openWorkspace } from './workspace'

const legalName = 'Example Foods Private Limited'

async function addCashier(page: Page) {
  const password = randomUUID()
  await openWorkspace(page, 'Staff')
  await button(page, 'Add account').click()
  await page.getByLabel('Username', { exact: true }).fill('barista')
  await page.getByRole('combobox', { name: 'Role' }).selectOption('cashier')
  await page.getByLabel('New password').fill(password)
  await page.getByLabel('Confirm password').fill(password)
  await button(page, 'Review changes').click()
  await button(page, 'Confirm changes').click()
  await expect(page.getByRole('dialog')).toBeHidden()
  return { username: 'barista', password }
}

async function reviewCompany(page: Page) {
  await openWorkspace(page, 'Settings')
  const name = page.getByLabel('Registered legal name')
  await expect(name).toHaveValue('')
  await expect(button(page, 'Confirm company')).toHaveCount(0)
  await name.fill(legalName)
  await page.getByLabel('Company type').selectOption('private-limited')
  await button(page, 'Review company').click()
  await expect(button(page, 'Confirm company')).toBeVisible()
}

async function switchTo(page: Page, account: { username: string; password: string }) {
  await button(page, 'Switch account').click()
  await page.getByRole('combobox', { name: 'Account' }).selectOption(account.username)
  await page.getByLabel('Password', { exact: true }).fill(account.password)
  await button(page, 'Switch and continue').click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(button(page, 'Add Cappuccino')).toBeVisible()
}

async function checkCashierAccess(page: Page) {
  await expect(button(page, 'Confirm company')).toHaveCount(0)
  await expect(page.getByText(legalName)).toHaveCount(0)
  await button(page, 'Workspaces').click()
  await expect(button(page, 'Settings')).toHaveCount(0)
  await page.keyboard.press('Escape')
  const session = await page.request.get(new URL('/staff/session', page.url()).href)
  const { user, context } = await session.json()
  expect(user.username).toBe('barista')
  const headers = { 'X-Aurvenik-Session': context }
  const endpoint = new URL('/api/company', page.url()).href
  const data = { id: randomUUID(), expected: null, legalName, companyType: 'private-limited' }
  expect((await page.request.get(endpoint, { headers })).status()).toBe(403)
  expect((await page.request.put(endpoint, { headers, data })).status()).toBe(403)
}

test('ORG-001 discards a company review when the owner switches to a barista', async ({ page }) => {
  test.setTimeout(90_000)
  const store = await openStore()
  const app = buildApp(store)
  try {
    await app.register(fastifyStatic, { root: resolve('dist') })
    await page.goto(await app.listen({ host: '127.0.0.1', port: 0 }))
    const owner = await createOwner(page)
    const cashier = await addCashier(page)
    await reviewCompany(page)
    await switchTo(page, cashier)
    await checkCashierAccess(page)
    expect(await store.company.read()).toBeNull()
    await switchTo(page, owner)
    await reviewCompany(page)
    await button(page, 'Confirm company').click()
    await expect(page.getByRole('region', { name: 'Legal company' })).toContainText('Read only')
    expect(await store.company.read()).toMatchObject({ legalName })
  } finally {
    await app.close()
    await store.close()
  }
})

async function discardPrivateDraft(page: Page) {
  await button(page, 'Company profile').click()
  await page.getByLabel('Abbreviation', { exact: true }).fill('PRIVATE')
  await button(page, 'Review changes').click()
  await expect(button(page, 'Confirm changes')).toBeVisible()
  await button(page, 'Switch account').click()
  await expect(page.getByRole('dialog')).toContainText('Save or discard your settings changes')
  await button(page, 'Go back').click()
  await button(page, 'Cancel').click()
}

test('P01-A prevents a pending private approval crossing a staff switch', async ({ page }) => {
  test.setTimeout(90_000)
  const store = await openStore()
  const app = buildApp(store)
  try {
    await app.register(fastifyStatic, { root: resolve('dist') })
    await page.goto(await app.listen({ host: '127.0.0.1', port: 0 }))
    await createOwner(page)
    const cashier = await addCashier(page)
    await reviewCompany(page)
    await button(page, 'Confirm company').click()
    await expect(page.getByRole('region', { name: 'Legal company' })).toContainText('Read only')
    await discardPrivateDraft(page)
    await switchTo(page, cashier)
    await checkCashierAccess(page)
    await expect(page.getByText('PRIVATE', { exact: true })).toHaveCount(0)
    expect((await store.company.profile()).records).toEqual([])
  } finally {
    await app.close()
    await store.close()
  }
})
