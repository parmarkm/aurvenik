import { randomUUID, scryptSync } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import fastifyStatic from '@fastify/static'
import { expect, test, type Page } from '@playwright/test'
import { buildApp } from '../server/app'
import { openStore } from '../server/store'
import { button } from './batch-fixture'
import { closeClock, seedCollections } from './tenderFixture'
import { openWorkspace } from './workspace'

const password = randomUUID()
const salt = Buffer.alloc(16, 9)
const verifier = salt.toString('hex') + ':' + scryptSync(password, salt, 64).toString('hex')
const accounts = [
  { username: 'owner', role: 'admin', verifier },
  { username: 'sam', role: 'cashier', verifier },
  { username: 'chef', role: 'executive-chef', verifier },
] as const

async function signIn(page: Page, username: string) {
  await page.getByLabel('Username').fill(username)
  await page.getByLabel('Password').fill(password)
  await button(page, 'Sign in').click()
  await expect(button(page, 'Ask AI')).toBeVisible()
}

async function ask(page: Page) {
  await button(page, 'Ask AI').click()
  await page.getByLabel('AI request').fill("Reconcile today's collections")
  await button(page, 'Ask').click()
}

async function sameView(page: Page) {
  const totals = page.getByLabel('Collections by payment method')
  await expect(totals.locator('dd')).toHaveText(['₹100', '₹200', '₹0', '₹300'])
  await page.getByLabel('Trading period').selectOption('previous')
  await expect(totals.locator('dd')).toHaveText(['₹0', '₹0', '₹0', '₹0'])
  await ask(page)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByLabel('Trading period')).toHaveValue('current')
  await expect(totals.locator('dd')).toHaveText(['₹100', '₹200', '₹0', '₹300'])
  const count = page.getByLabel('Counted cash')
  await expect(count).toHaveValue('')
  await count.fill('100')
  await expect(page.getByText('Cash difference ₹0')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375)
}

async function deny(page: Page) {
  await button(page, 'Sign out').click()
  await signIn(page, 'chef')
  await ask(page)
  await expect(page.getByRole('dialog')).toContainText('Your account cannot perform this operation.')
  await expect(page.getByLabel('Collections by payment method')).toHaveCount(0)
  const origin = new URL(page.url()).origin
  const { context } = await (await page.request.get(origin + '/staff/session')).json()
  const reply = await page.request.get(origin + '/api/closing?period=current', {
    headers: { 'X-Aurvenik-Session': context },
  })
  expect(reply.status()).toBe(403)
}

test('PAY-01B · a cashier sees the same split collections from the workspace or local prompt', async ({ page }) => {
  test.setTimeout(90_000)
  await page.setViewportSize({ width: 375, height: 740 })
  const path = await mkdtemp(join(tmpdir(), 'tender-ui-'))
  await seedCollections(path, [{ total: 30000, tender: { cash: 10000, upi: 20000 } }])
  const store = await openStore(path, closeClock)
  const app = buildApp(store, undefined, undefined, { secure: false, accounts: [...accounts] })
  try {
    await store.closing.saveSettings({ cutoff: '00:00', secondSigner: 'owner' })
    await app.register(fastifyStatic, { root: resolve('dist') })
    await page.goto(await app.listen({ host: '127.0.0.1', port: 0 }))
    await signIn(page, 'sam')
    await openWorkspace(page, 'Night close')
    await sameView(page)
    expect(await store.closing.saved('2026-12-14')).toBeUndefined()
    await deny(page)
  } finally {
    await app.close()
    await store.close()
    await rm(path, { force: true, recursive: true })
  }
})
