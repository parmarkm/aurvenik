import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'
import fastifyStatic from '@fastify/static'
import { expect, test, type Page } from '@playwright/test'
import { buildSignedInApp as buildApp } from './fixture-app'
import { openBakeryFixture } from './bakery-store'
import { batchLocations } from '../shared/batches'
import { button } from './batch-fixture'
import { openWorkspace } from './workspace'

type Store = Awaited<ReturnType<typeof openBakeryFixture>>
const midnight = new Date('2026-12-16T00:00:00+05:30')

async function dispatch(store: Store) {
  const { batches } = store
  const { number } = await batches.save({
    operationId: randomUUID(), quantity: 10, productId: 'bread', menuRevision: 0, recipeRevision: 1,
    days: 1, manufactured: '2026-12-14',
  })
  await batches.complete(number, 10)
  await batches.dispatch(number, { operationId: randomUUID(), quantity: 7 })
}

async function ticket(page: Page) {
  await openWorkspace(page, 'Batches')
  await button(page, 'View Plan #0001').click()
}

async function loseReceipt(page: Page, accepted: boolean) {
  const attempts: string[] = []
  await page.route('**/api/batches/1/receipts', async route => {
    attempts.push(route.request().postDataJSON().operationId)
    if (attempts.length > 1) return route.continue()
    if (accepted) expect((await route.fetch()).ok()).toBe(true)
    await route.abort()
  })
  await button(page, 'Confirm outlet receipt').click()
  await expect(button(page, 'Retry receipt')).toBeVisible()
  return attempts
}

async function retryAfterMidnight(page: Page, accepted: boolean) {
  await page.reload()
  await ticket(page)
  await expect(button(page, 'Confirm expired transfer')).toHaveCount(0)
  await button(page, 'Retry receipt').click()
  if (!accepted) {
    await expect(page.getByRole('alert')).toContainText('expired')
    await button(page, 'Refresh transfers').click()
  }
  await expect(page.getByLabel('Expired quantity')).toHaveAttribute('max', accepted ? '5' : '7')
  await expect(button(page, 'Confirm outlet receipt')).toHaveCount(0)
}

async function exercise(page: Page, accepted: boolean, expire: () => void) {
  await ticket(page)
  await page.getByLabel('Units received at outlet').fill('2')
  const attempts = await loseReceipt(page, accepted)
  expire()
  await retryAfterMidnight(page, accepted)
  expect(attempts).toEqual([expect.any(String), attempts[0]])
}

for (const accepted of [false, true]) {
  test('a pre-midnight receipt lost ' + (accepted ? 'after' : 'before') + ' acceptance resolves before counting expired units', async ({ page }) => {
    test.setTimeout(90_000)
    let now = new Date('2026-12-14T08:00:00+05:30')
    const store = await openBakeryFixture(undefined, () => now)
    const app = buildApp(store)
    try {
      await dispatch(store)
      now = new Date(+midnight - 1)
      await app.register(fastifyStatic, { root: resolve('dist') })
      await page.goto(await app.listen({ host: '127.0.0.1', port: 0 }))
      await exercise(page, accepted, () => { now = midnight })
      const [plan] = (await store.batches.read()).plans
      expect(batchLocations(plan)).toEqual({ bakery: 3, transit: accepted ? 5 : 7, received: accepted ? 2 : 0 })
      expect(plan.waste).toBeUndefined()
      expect((await store.stock.read()).bread.outlet).toBe(0)
    } finally {
      await page.goto('about:blank')
      await app.close()
      await store.close()
    }
  })
}
