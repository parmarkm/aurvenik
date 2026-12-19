import { randomUUID, scryptSync } from 'node:crypto'
import { resolve } from 'node:path'
import fastifyStatic from '@fastify/static'
import { expect, test, type Page } from '@playwright/test'
import { buildApp } from '../server/app'
import { openBakeryFixture } from './bakery-store'
import { button } from './batch-fixture'

const password = 'practice-close-test'
const salt = Buffer.alloc(16, 4)
const verifier = salt.toString('hex') + ':' + scryptSync(password, salt, 64).toString('hex')
type Store = Awaited<ReturnType<typeof openBakeryFixture>>

async function enter(page: Page, username: string) {
  await page.getByLabel('Username').fill(username)
  await page.getByLabel('Password').fill(password)
  await button(page, 'Sign in').click()
  await expect(button(page, 'Ask AI')).toBeVisible()
}

async function ask(page: Page, text: string) {
  await button(page, 'Ask AI').click()
  await page.getByLabel('AI request').fill(text)
  await button(page, 'Ask').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
}

async function propose(page: Page, text: string) {
  await page.getByLabel('Close instructions').fill(text)
  await button(page, 'Review request').click()
}

async function preferences(page: Page, store: Store) {
  await enter(page, 'owner')
  await ask(page, 'Set trading day cutoff to 02:00')
  await expect(page.getByLabel('Trading-day cutoff')).toHaveValue('02:00')
  await propose(page, 'Set second signer to owner')
  await expect(page.getByLabel('Designated second signer')).toHaveValue('owner')
  expect((await store.closing.view(false)).settings).toEqual({ cutoff: '00:00', secondSigner: '' })
  await button(page, 'Save close settings').click()
  await expect(page.getByText(/You are the designated signer/)).toBeVisible()
  await button(page, 'Sign out').click()
}

async function count(page: Page) {
  await enter(page, 'cashier')
  await ask(page, 'Set bakery count for batch 1 to 9')
  const bakery = page.getByLabel('bakery count for batch 1')
  await expect(bakery).toHaveValue('9')
  await expect(page.getByText('Short 1')).toBeVisible()
  await bakery.fill('10')
  await propose(page, 'Set outlet count for batch 1 to 0')
  await ask(page, 'Set counted cash to ₹300.50')
  await expect(page.getByLabel('Counted cash')).toHaveValue('300.50')
  await propose(page, 'Show previous night close')
  await expect(page.getByText(/Trading day 2026-12-12/)).toBeVisible()
  await expect(bakery).toHaveValue('')
  await propose(page, 'Open night close')
  await expect(bakery).toHaveValue('10')
  await expect(page.getByLabel('outlet count for batch 1')).toHaveValue('0')
  await expect(page.getByLabel('Counted cash')).toHaveValue('300.50')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375)
}

async function recount(page: Page, store: Store) {
  await store.batches.dispatch(1, { operationId: randomUUID(), quantity: 3 })
  await propose(page, 'Review night close')
  expect(await store.closing.saved('2026-12-13')).toBeUndefined()
  await button(page, 'Submit for second sign-off').click()
  await expect(page.getByRole('alert')).toContainText('Refresh and recount')
  await propose(page, 'Refresh night close')
  await expect(page.getByRole('alert')).toContainText('Recount before submitting')
  await expect(page.getByLabel('Counted cash')).toHaveValue('')
  await propose(page, 'Set bakery count for batch 1 to 7')
  await page.getByLabel('outlet count for batch 1').fill('0')
  await page.getByLabel('Counted cash').fill('0')
  await ask(page, 'Submit night close')
  expect(await store.closing.saved('2026-12-13')).toBeUndefined()
  await button(page, 'Submit for second sign-off').click()
  await expect(page.getByText(/Awaiting second sign-off/)).toBeVisible()
  await button(page, 'Sign out').click()
}

async function sign(page: Page, store: Store) {
  await enter(page, 'owner')
  await ask(page, 'Open saved close for 2026-12-13')
  await expect(page.getByLabel('Saved close date')).toHaveValue('2026-12-13')
  await expect(page.getByText(/Awaiting second sign-off/)).toBeVisible()
  await ask(page, 'Sign night close')
  expect((await store.closing.saved('2026-12-13'))?.signature).toBeUndefined()
  await button(page, 'Sign off close').click()
  await expect(page.getByText(/Signed by owner/)).toBeVisible()
}

test('manual and prompt close edits share counts, version checks and explicit sign-off', async ({ page }) => {
  test.setTimeout(90_000)
  await page.setViewportSize({ width: 375, height: 740 })
  const store = await openBakeryFixture(undefined, () => new Date('2026-12-13T14:00:00Z'))
  const assistant = { baseUrl: 'http://127.0.0.1:4000', model: 'default' }
  const app = buildApp(store, assistant, undefined, { secure: false, accounts: [
    { username: 'owner', role: 'admin', verifier }, { username: 'cashier', role: 'cashier', verifier },
  ] })
  try {
    await store.batches.save({
      operationId: randomUUID(), productId: 'bread', menuRevision: 0, recipeRevision: 1,
      quantity: 10, manufactured: '2026-12-13', days: 7,
    })
    await store.batches.complete(1, 10)
    await app.register(fastifyStatic, { root: resolve('dist') })
    await page.goto(await app.listen({ host: '127.0.0.1', port: 0 }))
    await preferences(page, store)
    await count(page)
    await recount(page, store)
    await sign(page, store)
  } finally { await app.close(); await store.close() }
})
