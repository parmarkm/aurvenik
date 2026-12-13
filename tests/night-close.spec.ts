import { openWorkspace } from './workspace'
import { scryptSync } from 'node:crypto'
import { resolve } from 'node:path'
import fastifyStatic from '@fastify/static'
import { expect, test, type Page } from '@playwright/test'
import { buildApp } from '../server/app'
import { openStore } from '../server/store'

const password = 'night-close-test-password'
const salt = Buffer.alloc(16, 1)
const verifier = salt.toString('hex') + ':' + scryptSync(password, salt, 64).toString('hex')
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

async function signIn(page: Page, username: string) {
  await page.getByLabel('Username').fill(username)
  await page.getByLabel('Password').fill(password)
  await button(page, 'Sign in').click()
  await openWorkspace(page, 'Night close')
}

test('cashier can close with AI off and owner signs the saved close', async ({ page }) => {
  test.setTimeout(60_000)
  await page.setViewportSize({ width: 375, height: 740 })
  const store = await openStore(undefined, () => new Date('2026-12-13T14:00:00Z'))
  await store.closing.saveSettings({ cutoff: '02:00', secondSigner: 'owner' })
  const app = buildApp(store, undefined, undefined, {
    secure: false,
    accounts: [{ username: 'owner', role: 'admin', verifier }, { username: 'counter', role: 'cashier', verifier }],
  })
  await app.register(fastifyStatic, { root: resolve('dist') })
  try {
    await page.goto(await app.listen({ host: '127.0.0.1', port: 0 }))
    await signIn(page, 'counter')
    await page.getByLabel('Counted cash').fill('10')
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375)
    await expect(page.getByText('Cash difference ₹10')).toBeVisible()
    await button(page, 'Submit for second sign-off').click()
    await expect(page.getByRole('status')).toContainText('Awaiting second sign-off from owner')
    await expect(button(page, 'Sign off close')).toHaveCount(0)
    await button(page, 'Sign out').click()
    await signIn(page, 'owner')
    await button(page, 'Sign off close').click()
    await expect(page.getByRole('status')).toContainText('Signed by owner')
  } finally { await app.close(); await store.close() }
})
