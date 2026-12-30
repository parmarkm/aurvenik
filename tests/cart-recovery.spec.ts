import { stockCoffee } from './cleared-sale'
import { randomUUID, scryptSync } from 'node:crypto'
import { resolve } from 'node:path'
import fastifyStatic from '@fastify/static'
import { expect, test, type Page } from '@playwright/test'
import { buildApp } from '../server/app'
import { openBakeryFixture } from './bakery-store'
import type { RecoverableCart } from '../shared/carts'
import { cartCode } from '../shared/cartPrompt'
import { button } from './batch-fixture'
import { ask, login } from './practice-day/setup'

type Store = Awaited<ReturnType<typeof openBakeryFixture>>
const password = randomUUID()
const salt = Buffer.alloc(16, 1)
const verifier = salt.toString('hex') + ':' + scryptSync(password, salt, 64).toString('hex')

async function setup(store: Store, ai: boolean) {
  const move = { quantity: 1, operationId: randomUUID() }
  await stockCoffee(store)
  const { number } = await store.batches.save({
    ...move, productId: 'bread', menuRevision: 0, recipeRevision: 1, days: 1, manufactured: '2026-12-18',
  })
  await store.batches.complete(number, 1)
  await store.batches.dispatch(number, { quantity: 1, operationId: randomUUID() })
  await store.batches.receive(number, { quantity: 1, operationId: randomUUID() })
  const app = buildApp(store, ai ? { baseUrl: 'http://127.0.0.1:1', model: 'default' } : undefined, undefined, {
    secure: false, accounts: [{ username: 'owner', role: 'admin', verifier }, { username: 'barista', role: 'cashier', verifier }],
  })
  await app.register(fastifyStatic, { root: resolve('dist') })
  return app
}

async function start(page: Page, url: string, username = 'barista') {
  await page.goto(url)
  await login(page, { username, password })
}

async function reserve(page: Page, url: string) {
  await start(page, url)
  await button(page, 'Add Cappuccino').click()
  await button(page, 'Add Sourdough Loaf').click()
  await button(page, 'Takeaway').click()
  await expect(button(page, 'Charge')).toBeEnabled()
  const [cart]: RecoverableCart[] = await (await page.request.get(url + '/api/carts')).json()
  expect(cart).toMatchObject({ owner: 'barista', service: 'Takeaway', allocation: [{ batch: 1, quantity: 1 }] })
  return cart
}

async function review(page: Page, cart: RecoverableCart, action: 'Recover' | 'Release', ai: boolean) {
  const text = action + ' cart ' + cartCode(cart.orderId)
  if (ai) await ask(page, text)
  else {
    await button(page, 'Held orders').click()
    await button(page, 'Open carts').click()
    await button(page, text).click()
  }
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('Cappuccino')
  await expect(dialog).toContainText('Sourdough Loaf')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(page.viewportSize()?.width)
}

async function recover(page: Page, old: Page, store: Store, cart: RecoverableCart) {
  await page.route('**/api/carts/recover', async route => {
    expect((await route.fetch()).ok()).toBe(true)
    await route.abort()
  }, { times: 1 })
  await button(page, 'Confirm recovery').click()
  await button(page, 'Retry recovery').click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await button(old, 'Charge').click()
  await expect(old.getByRole('dialog')).toContainText('This cart changed')
  await expect(button(old, 'Confirm cash')).toHaveCount(0)
  await page.reload()
  await expect(button(page, 'Takeaway')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('complementary')).toContainText('P000001')
  await button(page, 'Charge').click()
  await expect(page.getByRole('dialog')).toContainText('Payment review is reserved')
  const admin = { username: 'owner', admin: true }
  const [current] = await store.carts.list(admin)
  const takeover = { orderId: cart.orderId, previous: current.command, command: randomUUID() }
  await expect(store.carts.recover(takeover, admin)).rejects.toMatchObject({ statusCode: 409 })
  await button(page, 'Confirm cash').click()
  await expect(page.getByRole('dialog')).toContainText('Payment complete')
  expect((await store.today()).sales).toMatchObject([{ operationId: cart.orderId, total: 18000, batches: cart.allocation }])
  expect((await store.stock.read()).bread.outlet).toBe(0)
}

async function release(owner: Page, old: Page, store: Store) {
  const confirm = button(owner, 'Confirm release')
  await expect(confirm).toBeDisabled()
  await owner.getByLabel('Reason for release').fill('Customer left and cashier checked the till')
  await owner.getByLabel('I verified this cart was abandoned').check()
  expect((await store.stock.read()).bread.outlet).toBe(0)
  await confirm.click()
  await expect.poll(async () => (await store.stock.read()).bread.outlet).toBe(1)
  await button(old, 'Increase Cappuccino').click()
  await expect(old.getByRole('alert')).toContainText('This cart')
  await expect(button(old, 'Charge')).toBeDisabled()
  expect((await store.today()).count).toBe(0)
}

for (const ai of [true, false]) for (const action of ['Recover', 'Release'] as const) {
  test(action + ' a cart on another device via ' + (ai ? 'local prompt' : 'manual controls'), async ({ page, browser }) => {
    test.setTimeout(90_000)
    const store = await openBakeryFixture(undefined, () => new Date('2026-12-18T09:00:00Z'))
    const app = await setup(store, ai)
    const other = await browser.newPage()
    try {
      const url = await app.listen({ host: '127.0.0.1', port: 0 })
      const cart = await reserve(page, url)
      if (action === 'Release') await other.setViewportSize({ width: 375, height: 812 })
      await start(other, url, action === 'Recover' ? 'barista' : 'owner')
      await expect(button(other, 'Add Sourdough Loaf')).toBeDisabled()
      await review(other, cart, action, ai)
      expect((await store.stock.read()).bread.outlet).toBe(0)
      if (action === 'Recover') await recover(other, page, store, cart)
      else await release(other, page, store)
      const { events } = await store.activity.read({ search: 'batch #1' })
      const decision = action === 'Recover' ? 'Cart recovered' : 'Cart released'
      const entries = events.filter(entry => entry.action === decision)
      expect(entries).toMatchObject([{ actor: action === 'Recover' ? 'barista' : 'owner' }])
      expect(entries[0].links).toContain(cart.orderId)
      expect(await (await other.request.get(url + '/api/carts')).json()).toEqual([])
    } finally { await other.close(); await app.close(); await store.close() }
  })
}

test('expired reserved stock prevents the cash dialog before payment', async ({ page }) => {
  let now = new Date('2026-12-18T09:00:00Z')
  const store = await openBakeryFixture(undefined, () => now)
  const app = await setup(store, false)
  try {
    const url = await app.listen({ host: '127.0.0.1', port: 0 })
    await reserve(page, url)
    now = new Date('2026-12-21T09:00:00Z')
    await button(page, 'Charge').click()
    await expect(page.getByRole('dialog')).toContainText('expired')
    await expect(button(page, 'Confirm cash')).toHaveCount(0)
    expect((await store.today()).count).toBe(0)
  } finally { await app.close(); await store.close() }
})
