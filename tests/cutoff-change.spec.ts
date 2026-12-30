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
const password = randomUUID()
const salt = Buffer.alloc(16, 6)
const verifier = salt.toString('hex') + ':' + scryptSync(password, salt, 64).toString('hex')
const schedule = 'Scheduled cutoff · 15 Dec 2026 at 00:00 IST'

async function closeDay(store: Store) {
  await store.closing.saveSettings({ cutoff: '02:00', secondSigner: 'owner' })
  await stockCoffee(store)
  const sale = await payReviewed(store, {
    operationId: randomUUID(), service: 'Dine in', items: [{ productId: 'coffee', quantity: 2 }],
  })
  const { day, version } = (await store.closing.view(false)).preview
  const id = randomUUID()
  await store.closing.submit({ id, day, version, cash: sale.total, counts: {} }, 'cashier')
  return store.closing.sign(day, 'owner', id)
}

async function prepareChange(page: Page, prompt: boolean) {
  const cutoff = page.getByLabel('Trading-day cutoff')
  if (prompt) await ask(page, 'Set trading day cutoff to 00:00')
  else {
    await openWorkspace(page, 'Night close')
    await page.getByText('Close settings', { exact: true }).press('Enter')
    await cutoff.fill('00:00')
  }
  await expect(cutoff).toHaveValue('00:00')
  await expect(cutoff).toHaveAccessibleDescription(/end of the next trading day/)
  await expect(page.getByText(schedule)).toHaveCount(0)
}

async function saveChange(page: Page, store: Store) {
  expect((await store.closing.view(false)).settings.cutoff).toBe('02:00')
  const save = button(page, 'Save close settings')
  await page.route('**/api/closing/settings', route => route.abort(), { times: 1 })
  await save.click()
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(page.getByLabel('Trading-day cutoff')).toHaveValue('00:00')
  await save.click()
  await expect(page.getByText(schedule)).toBeVisible()
  await expect(page.getByLabel('Trading period')).toHaveValue('current')
  await expect(page.getByText('Trading day 2026-12-13 · Cutoff 02:00 IST')).toBeVisible()
  await expect(page.getByLabel('Collections by payment method').locator('dd').first()).toHaveText('₹240')
  await expect(page.getByLabel('Collections by payment method')).toContainText('1 paid order')
  await expect(page.getByText(/Signed by owner/)).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(page.viewportSize()?.width)
}

async function checkTransition(page: Page, setTime: (value: Date) => void) {
  setTime(new Date('2026-12-14T02:00:00+05:30'))
  const period = page.getByLabel('Trading period')
  await period.selectOption('previous')
  await expect(page.getByText('Trading day 2026-12-13 · Cutoff 02:00 IST')).toBeVisible()
  await period.selectOption('current')
  await expect(page.getByText('Trading day 2026-12-14 · 02:00 to 00:00 IST the next day')).toBeVisible()
  await expect(page.getByLabel('Collections by payment method').locator('dd').first()).toHaveText('₹0')
  await expect(page.getByLabel('Collections by payment method')).toContainText('0 paid orders')
  setTime(new Date('2026-12-15T00:00:00+05:30'))
  await button(page, 'Refresh').click()
  await expect(page.getByText('Trading day 2026-12-15 · Cutoff 00:00 IST')).toBeVisible()
  await expect(page.getByText(schedule)).toHaveCount(0)
}

for (const prompt of [true, false]) {
  test('a signed day keeps its cutoff after a ' + (prompt ? 'prompt' : 'manual') + ' change', async ({ page }) => {
    test.setTimeout(90_000)
    let now = new Date('2026-12-14T01:30:00+05:30')
    const store = await openStore(undefined, () => now)
    const assistant = prompt ? { baseUrl: 'http://127.0.0.1:1', model: 'default' } : undefined
    const app = buildApp(store, assistant, undefined, { secure: false, accounts: [
      { username: 'owner', role: 'admin', verifier }, { username: 'cashier', role: 'cashier', verifier },
    ] })
    try {
      const original = await closeDay(store)
      if (prompt) await page.setViewportSize({ width: 375, height: 740 })
      await app.register(fastifyStatic, { root: resolve('dist') })
      await page.goto(await app.listen({ host: '127.0.0.1', port: 0 }))
      await login(page, { username: 'owner', password })
      await prepareChange(page, prompt)
      await saveChange(page, store)
      await checkTransition(page, value => { now = value })
      expect(await store.closing.saved(original.input.day)).toEqual(original)
    } finally { await app.close(); await store.close() }
  })
}
