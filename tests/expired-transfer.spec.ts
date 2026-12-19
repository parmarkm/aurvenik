import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'
import fastifyStatic from '@fastify/static'
import { expect, test, type Page } from '@playwright/test'
import { buildSignedInApp as buildApp } from './fixture-app'
import { openBakeryFixture } from './bakery-store'
import { button } from './batch-fixture'
import { ask } from './practice-day/setup'
import { openWorkspace } from './workspace'

type Store = Awaited<ReturnType<typeof openBakeryFixture>>
const photo = 'public/branding/nuark.png'
const move = (quantity: number) => ({ operationId: randomUUID(), quantity })

async function dispatch({ batches }: Store) {
  const { number } = await batches.save({
    ...move(10), productId: 'bread', menuRevision: 0, recipeRevision: 1, days: 1, manufactured: '2026-12-14',
  })
  await batches.complete(number, 10)
  await batches.dispatch(number, move(7))
}

async function openExpired(page: Page) {
  await openWorkspace(page, 'Batches')
  await expect(button(page, 'View Plan #0001')).toContainText('7 expired in transit')
  const search = page.getByLabel('Search plans')
  await search.fill('P000001')
  await search.press('Enter')
  await expect(button(page, 'Confirm outlet receipt')).toHaveCount(0)
  await expect(button(page, 'Confirm dispatch')).toHaveCount(0)
}

async function evidence(page: Page, destination: string, units: string) {
  const submit = button(page, 'Confirm expired transfer')
  await expect(page.getByLabel('Transfer destination')).toHaveValue(destination)
  await expect(page.getByLabel('Expired quantity')).toHaveValue(units)
  await expect(submit).toBeDisabled()
  await page.getByLabel('Waste photo', { exact: true }).setInputFiles(photo)
  await expect(submit).toBeEnabled()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(page.viewportSize()?.width)
  return submit
}

async function receive(page: Page, ai: boolean, store: Store) {
  if (ai) {
    await ask(page, 'Receive 5 expired units from batch 1 at outlet')
    await expect(page.getByLabel('Expired quantity')).toHaveValue('5')
  } else await openExpired(page)
  await page.getByLabel('Expired quantity').fill('4')
  const confirm = await evidence(page, 'outlet', '4')
  await page.getByLabel('Expired quantity').fill('8')
  await expect(confirm).toBeDisabled()
  await page.getByLabel('Expired quantity').fill('4')
  expect((await store.batches.read()).plans[0].waste).toBeUndefined()
  await confirm.click()
  await expect(page.getByRole('dialog')).toContainText('3 in transit · 4 received at outlet')
  await button(page, 'Done').click()
}

async function returnStock(page: Page, ai: boolean) {
  if (ai) await ask(page, 'Return 3 expired units from batch 1 to bakery')
  else {
    await button(page, 'View Plan #0001').click()
    await page.getByLabel('Transfer destination').selectOption('bakery')
    await page.getByLabel('Expired quantity').fill('3')
  }
  const confirm = await evidence(page, 'bakery', '3')
  const ids: string[] = []
  await page.route('**/api/batches/1/waste/bakery', async route => {
    ids.push(route.request().postDataJSON().operationId)
    if (ids.length > 1) return route.continue()
    expect((await route.fetch()).ok()).toBe(true)
    await route.abort()
  })
  await confirm.click()
  await expect(button(page, 'Retry expired transfer')).toBeVisible()
  await page.reload()
  await openWorkspace(page, 'Batches')
  await button(page, 'View Plan #0001').click()
  await expect(page.getByRole('dialog')).toContainText('6 in bakery · 0 in transit · 4 received at outlet')
  await button(page, 'Retry expired transfer').click()
  await expect(button(page, 'Retry expired transfer')).toHaveCount(0)
  expect(ids).toEqual([expect.any(String), ids[0]])
}

async function review(page: Page, ai: boolean, store: Store) {
  await button(page, 'Waste').click()
  const ticket = page.getByRole('dialog')
  await expect(ticket).toContainText('7 awaiting review')
  await expect(ticket).toContainText('Dispatch #1 · 4 of 7')
  await expect(ticket).toContainText('Dispatch #1 · 3 of 7')
  if (ai) {
    await button(page, 'Done').click()
    await ask(page, 'Approve waste report #1 for batch 1')
  }
  await expect(ticket.getByRole('img', { name: 'Waste evidence for report #1' })).toBeVisible()
  expect((await store.batches.read()).plans[0].waste?.map(row => row.status)).toEqual(['pending', 'pending'])
  await button(page, 'Approve waste').first().click()
  await expect(ticket).toContainText('4 approved · 3 awaiting review')
  await button(page, 'Done').click()
  await button(page, 'Point of sale').click()
  await expect(button(page, 'Add Sourdough Loaf')).toBeDisabled()
  expect((await store.dashboard.read(true)).batches).toMatchObject([{
    bakery: 6, transit: 0, outlet: 0, availableBakery: 0, availableOutlet: 0, pendingWaste: 3, waste: 4,
  }])
}

for (const ai of [false, true]) {
  test('expired arrival and return with ' + (ai ? 'offline prompt review' : 'AI off'), async ({ page }) => {
    test.setTimeout(90_000)
    let clock = new Date('2026-12-14T09:00:00Z')
    const store = await openBakeryFixture(undefined, () => clock)
    const app = buildApp(store, ai ? { baseUrl: 'http://127.0.0.1:1', model: 'default' } : undefined)
    try {
      await dispatch(store)
      clock = new Date('2026-12-15T18:30:00Z')
      if (ai) await page.setViewportSize({ width: 375, height: 812 })
      await app.register(fastifyStatic, { root: resolve('dist') })
      await page.goto(await app.listen({ host: '127.0.0.1', port: 0 }))
      await receive(page, ai, store)
      await returnStock(page, ai)
      await review(page, ai, store)
    } finally {
      await page.goto('about:blank')
      await app.close()
      await store.close()
    }
  })
}
