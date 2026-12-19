import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'
import fastifyStatic from '@fastify/static'
import { expect, test, type Page } from '@playwright/test'
import { buildSignedInApp as buildApp } from './fixture-app'
import { openBakeryFixture } from './bakery-store'
import { dispatchBalances } from '../shared/transfer'
import { button } from './batch-fixture'
import { ask } from './practice-day/setup'
import { openWorkspace } from './workspace'

type Store = Awaited<ReturnType<typeof openBakeryFixture>>
const read = async (store: Store) => (await store.batches.read()).plans[0]
const done = async (page: Page) => button(page, 'Done').click()

async function produce(store: Store) {
  await store.batches.save({
    productId: 'bread', operationId: randomUUID(), menuRevision: 0, recipeRevision: 1,
    quantity: 10, days: 1, manufactured: '2026-12-16',
  })
  await store.batches.complete(1, 10)
}

async function open(page: Page) {
  await openWorkspace(page, 'Batches')
  await button(page, 'View Plan #0001').click()
}

async function dispatch(page: Page, ai: boolean, store: Store) {
  if (ai) await ask(page, 'Dispatch pieces 1, 2, 3 from batch 1')
  else {
    await open(page)
    await button(page, 'Individual pieces').click()
    await page.getByLabel('Pieces to send').fill('1, 2, 3')
  }
  await expect(page.getByLabel('Pieces to send')).toHaveValue('1, 2, 3')
  await page.getByLabel('Pieces to send').fill('1, 2, 2')
  await expect(button(page, 'Confirm dispatch')).toBeDisabled()
  await page.getByLabel('Pieces to send').fill('1, 2, 3')
  await expect(page.getByText('Send 3 to the outlet · 7 left to dispatch from the bakery')).toBeVisible()
  expect((await read(store)).dispatches).toBeUndefined()
  await button(page, 'Confirm dispatch').click()
  await expect(page.getByRole('dialog')).toContainText('3 in transit')
  await page.getByLabel('Units sent to outlet').fill('4')
  await button(page, 'Confirm dispatch').click()
  await expect(page.getByRole('dialog')).toContainText('7 in transit')
}

async function labels(page: Page, ai: boolean) {
  if (ai) {
    await done(page)
    await ask(page, 'Print piece labels for dispatch 1 of batch 1')
  } else {
    await page.getByText(/Dispatch history/).click()
    await button(page, 'Piece labels · #1').click()
  }
  await expect(page.getByRole('img', { name: /Transfer piece U/ })).toHaveCount(3)
  await page.emulateMedia({ media: 'print' })
  await expect(page.locator('.plan-slip')).toBeHidden()
  await expect(page.getByRole('img', { name: 'Transfer piece U000001003' })).toBeVisible()
  await page.emulateMedia({ media: 'screen' })
  await button(page, 'Back').click()
  await done(page)
}

async function startReceipt(page: Page, ai: boolean) {
  if (ai) {
    await ask(page, 'Receive pieces 1, 3 from dispatch 1 of batch 1')
    await expect(page.getByLabel('Pieces counted')).toHaveValue('1, 3')
  } else {
    await button(page, 'View Plan #0001').click()
    await expect(button(page, 'Confirm outlet receipt')).toBeDisabled()
    await page.getByLabel('Original dispatch').selectOption('1')
  }
  const field = page.getByLabel('Pieces counted')
  await field.fill('U000002001')
  await expect(button(page, 'Confirm outlet receipt')).toBeDisabled()
  await field.fill('U000001001')
  await field.press('Enter')
  await page.keyboard.type('U000001003')
  await field.press('Enter')
  await expect(button(page, 'Confirm outlet receipt')).toBeEnabled()
  await expect(page.getByText('Accept 2 at the outlet · 1 still pending on dispatch #1')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(page.viewportSize()?.width)
}

async function retry(page: Page, store: Store) {
  const requests: unknown[] = []
  await page.route('**/api/batches/1/receipts', async route => {
    requests.push(route.request().postDataJSON())
    if (requests.length > 1) return route.continue()
    expect((await route.fetch()).ok()).toBe(true)
    await route.abort()
  })
  await button(page, 'Confirm outlet receipt').click()
  await expect(button(page, 'Retry receipt')).toBeVisible()
  await page.reload()
  await open(page)
  await button(page, 'Retry receipt').click()
  await expect(page.getByLabel('Original dispatch')).toBeVisible()
  expect(requests).toEqual([requests[0], requests[0]])
  const plan = await read(store)
  expect(plan.receipts).toHaveLength(1)
  expect(dispatchBalances(plan)).toMatchObject([{ waiting: [2], remaining: 1 }, { remaining: 4 }])
  await page.getByLabel('Original dispatch').selectOption('2')
  await page.getByLabel('Units received at outlet').fill('4')
  await button(page, 'Confirm outlet receipt').click()
  await expect(page.getByRole('dialog')).toContainText('3 in bakery · 1 in transit · 6 received at outlet')
  await done(page)
}

async function handleExpiry(page: Page, ai: boolean, store: Store) {
  await page.reload()
  if (ai) await ask(page, 'Receive expired piece 2 from dispatch 1 of batch 1')
  else await open(page)
  const count = page.getByLabel('Pieces counted')
  if (ai) await expect(count).toHaveValue('2')
  await count.fill('3')
  await expect(button(page, 'Confirm expired transfer')).toBeDisabled()
  await count.fill('2')
  await page.getByLabel('Waste photo', { exact: true }).setInputFiles('public/branding/nuark.png')
  await button(page, 'Confirm expired transfer').click()
  await expect(page.getByRole('dialog')).toContainText('0 in transit')
  expect((await read(store)).waste).toMatchObject([{ dispatchLinks: [{ pieces: [2] }] }])
  expect((await store.stock.read()).bread.outlet).toBe(0)
}

for (const ai of [true, false]) {
  test('mixed transfers, labels, retry and exact expired pieces via ' + (ai ? 'local prompts' : 'manual entry'), async ({ page }) => {
    test.setTimeout(110_000)
    let now = new Date('2026-12-16T10:00:00+05:30')
    const store = await openBakeryFixture(undefined, () => now)
    const app = buildApp(store, ai ? { baseUrl: 'http://127.0.0.1:1', model: 'default' } : undefined)
    try {
      await produce(store)
      await app.register(fastifyStatic, { root: resolve('dist') })
      if (ai) await page.setViewportSize({ width: 375, height: 812 })
      await page.goto(await app.listen({ host: '127.0.0.1', port: 0 }))
      await dispatch(page, ai, store)
      await labels(page, ai)
      await startReceipt(page, ai)
      expect((await read(store)).receipts).toBeUndefined()
      await retry(page, store)
      now = new Date('2026-12-18T00:00:00+05:30')
      await handleExpiry(page, ai, store)
    } finally { await page.goto('about:blank'); await app.close(); await store.close() }
  })
}
