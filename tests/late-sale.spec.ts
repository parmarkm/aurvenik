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

type Store = Awaited<ReturnType<typeof openStore>>
const day = '2026-12-13'
const password = randomUUID()
const salt = Buffer.alloc(16, 5)
const verifier = salt.toString('hex') + ':' + scryptSync(password, salt, 64).toString('hex')

function sellCoffee(store: Store) {
  return payReviewed(store, {
    operationId: randomUUID(), service: 'Dine in', items: [{ productId: 'coffee', quantity: 1 }],
  })
}

async function enter(page: Page, url: string, username: string) {
  await page.goto(url)
  await login(page, { username, password })
  await openWorkspace(page, 'Night close')
}

async function firstCount(page: Page, store: Store, url: string) {
  await sellCoffee(store)
  await page.setViewportSize({ width: 375, height: 740 })
  await enter(page, url, 'cashier')
  await page.getByLabel('Counted cash').fill('120')
  await button(page, 'Submit for second sign-off').click()
  await expect(page.getByRole('status')).toContainText('Awaiting second sign-off from owner')
}

async function preventStaleSignature(owner: Page, store: Store, url: string) {
  await enter(owner, url, 'owner')
  await expect(button(owner, 'Sign off close')).toBeVisible()
  await sellCoffee(store)
  await button(owner, 'Sign off close').click()
  await expect(owner.getByRole('alert')).toContainText(/Sales changed/i)
  expect((await store.closing.saved(day))?.signature).toBeUndefined()
  await button(owner, 'Refresh').click()
  await expect(owner.getByRole('heading', { name: 'Recount required' })).toBeVisible()
  await expect(button(owner, 'Sign off close')).toHaveCount(0)
}

async function loseReply(page: Page, path: 'submit' | 'sign') {
  await page.route('**/api/closing/' + path, async route => {
    const response = await route.fetch()
    expect(response.ok()).toBeTruthy()
    await route.abort()
  }, { times: 1 })
}

async function recount(page: Page, store: Store) {
  await ask(page, 'Recount night close')
  await expect(page.getByRole('heading', { name: 'Recount required' })).toBeVisible()
  await expect(page.getByLabel('Counted cash')).toHaveValue('')
  await ask(page, 'Set counted cash to ₹240')
  await expect(page.getByLabel('Counted cash')).toHaveValue('240')
  expect((await store.closing.saved(day))?.input.cash).toBe(12000)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375)
  await loseReply(page, 'submit')
  await button(page, 'Submit recount').click()
  await expect(page.getByRole('alert').filter({ hasText: /fetch|network/i })).toBeVisible()
  await button(page, 'Submit recount').click()
  await expect(page.getByRole('status')).toContainText('Awaiting second sign-off from owner')
}

async function approve(owner: Page, store: Store) {
  await button(owner, 'Refresh').click()
  await expect(button(owner, 'Sign off close')).toBeVisible()
  await ask(owner, 'Sign night close')
  expect((await store.closing.saved(day))?.signature).toBeUndefined()
  await loseReply(owner, 'sign')
  await button(owner, 'Sign off close').click()
  await expect(owner.getByRole('alert')).toBeVisible()
  await button(owner, 'Sign off close').click()
  await expect(owner.getByRole('status')).toContainText('Signed by owner')
  expect((await store.closing.review(day)).history).toHaveLength(1)
  expect(await store.closing.saved(day)).toMatchObject({
    input: { cash: 24000 }, preview: { cash: 24000, orders: 2 }, signature: { by: 'owner' },
  })
  const history = owner.locator('details').filter({ hasText: 'Earlier submissions' })
  await history.locator('summary').click()
  await expect(history.getByText(/Counted cash ₹120/)).toBeVisible()
}

async function afterSignature(owner: Page, cashier: Page, store: Store) {
  await cashier.setViewportSize({ width: 1280, height: 800 })
  await button(cashier, 'Point of sale').click()
  await button(cashier, 'Add Cappuccino').click()
  await button(cashier, 'Charge').click()
  await button(cashier, 'Confirm cash').click()
  await expect(cashier.getByRole('dialog')).toContainText('₹120')
  await expect(owner.getByRole('heading', { name: 'Recount required' })).toBeVisible()
  const notice = owner.getByRole('region', { name: 'Recount required' })
  await expect(notice).toContainText('₹360')
  await expect(notice).toContainText('#0003')
  await expect(owner.getByRole('status').filter({ hasText: 'Signed by owner' })).toHaveCount(0)
  await expect(button(owner, 'Sign off close')).toHaveCount(0)
  expect((await store.closing.saved(day))?.signature?.by).toBe('owner')
  await button(cashier, 'New order').click()
  await openWorkspace(cashier, 'Night close')
  await expect(cashier.getByRole('heading', { name: 'Recount required' })).toBeVisible()
}

async function afterCutoff(owner: Page, cashier: Page, store: Store) {
  await ask(cashier, 'Recount night close')
  await expect(cashier.getByLabel('Saved close date')).toHaveValue(day)
  const form = cashier.locator('form').filter({ has: cashier.getByLabel('Counted cash') })
  const totals = form.getByLabel('Collections by payment method')
  await expect(totals.locator('dd').first()).toHaveText('₹360')
  await expect(totals).toContainText('3 paid orders')
  await cashier.getByLabel('Counted cash').fill('360')
  await button(cashier, 'Submit recount').click()
  await expect(cashier.getByRole('status')).toContainText('Awaiting second sign-off')
  await button(owner, 'Refresh').click()
  await expect(owner.getByLabel('Saved close date')).toHaveValue(day)
  await button(owner, 'Sign off close').click()
  await expect(owner.getByRole('status')).toContainText('Signed by owner')
  expect((await store.closing.view(true)).record?.preview.cash).toBe(36000)
  expect((await store.closing.view(false)).record).toBeUndefined()
}

function practiceApp(store: Store) {
  const assistant = { baseUrl: 'http://127.0.0.1:1', model: 'default' }
  return buildApp(store, assistant, undefined, { secure: false, accounts: [
    { username: 'owner', role: 'admin', verifier }, { username: 'cashier', role: 'cashier', verifier },
  ] })
}

test('late sales require a fresh cashier count and explicit sign-off across two sessions', async ({ page, browser }) => {
  test.setTimeout(90_000)
  let now = new Date(day + 'T20:00:00Z') // 01:30 IST before cutoff
  const store = await openStore(undefined, () => now)
  const owner = await browser.newPage()
  await stockCoffee(store)
  const app = practiceApp(store)
  try {
    await store.closing.saveSettings({ cutoff: '02:00', secondSigner: 'owner' })
    await app.register(fastifyStatic, { root: resolve('dist') })
    const url = await app.listen({ host: '127.0.0.1', port: 0 })
    await firstCount(page, store, url)
    await preventStaleSignature(owner, store, url)
    await recount(page, store)
    await approve(owner, store)
    await afterSignature(owner, page, store)
    now = new Date(day + 'T20:30:00Z')
    await afterCutoff(owner, page, store)
  } finally {
    await owner.close()
    await app.close()
    await store.close()
  }
})
