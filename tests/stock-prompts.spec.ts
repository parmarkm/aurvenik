import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import fastifyStatic from '@fastify/static'
import { expect, test, type Page } from '@playwright/test'
import { buildSignedInApp as buildApp } from './fixture-app'
import { openBakeryFixture } from './bakery-store'
import { button } from './batch-fixture'

type Store = Awaited<ReturnType<typeof openBakeryFixture>>
const move = (quantity: number) => ({ quantity, operationId: randomUUID() })

async function prepare(store: Store) {
  const batch = await store.batches.save({
    ...move(10), productId: 'bread', menuRevision: 0, recipeRevision: 1, days: 7, manufactured: '2026-12-13',
  })
  const number = batch.number
  await store.batches.complete(number, 10)
  await store.replenishments.request(number, move(3))
  await store.replenishments.request(number, move(2))
  await store.batches.dispatch(number, move(1))
  await store.batches.receive(number, move(1))
  const photo = (await readFile('public/branding/nuark.png')).toString('base64')
  await store.waste.report(number, 'bakery', { ...move(1), reason: 'Wet packet', photo }, 'chef')
  await store.waste.report(number, 'outlet', { ...move(1), reason: 'Torn packet', photo }, 'cashier')
}

async function prompt(page: Page, text: string) {
  await page.getByLabel('Batch instructions').fill(text)
  await button(page, 'Review suggestion').click()
}

async function cancellation(page: Page, store: Store) {
  await button(page, 'Ask AI').click()
  await page.getByLabel('AI request').fill('Cancel remaining request for batch 1')
  await button(page, 'Ask').click()
  await expect(page.getByRole('alert')).toContainText('Specify a request number')
  await prompt(page, 'Cancel remaining request #1 for batch 1')
  await expect(page.getByRole('dialog')).toContainText('3 requested · 1 dispatched · 2 pending')
  expect((await store.batches.read()).plans[0].replenishments?.[0].cancelled).toBeUndefined()
  await button(page, 'Cancel remaining request').click()
  await expect(page.getByRole('dialog')).toContainText('Remaining cancelled')
  const requests = (await store.batches.read()).plans[0].replenishments!
  expect(requests[0]).toMatchObject({ cancelled: true, sent: 1 })
  expect(requests[1].cancelled).toBeUndefined()
  await button(page, 'Done').click()
}

async function waste(page: Page, store: Store) {
  await prompt(page, 'Show pending waste')
  await expect(page.getByRole('region', { name: 'Waste awaiting review' })).toBeFocused()
  await prompt(page, 'Approve waste for batch 1')
  await expect(page.getByRole('alert')).toContainText('Specify a waste report number')
  await prompt(page, 'Reject waste report #2 for batch 1')
  const ticket = page.getByRole('dialog')
  await expect(ticket).toContainText('Torn packet')
  await expect(ticket).not.toContainText('Wet packet')
  await expect(ticket.getByRole('img', { name: 'Waste evidence for report #2' })).toBeVisible()
  await expect(button(page, 'Approve waste')).toHaveCount(0)
  expect((await store.batches.read()).plans[0].waste?.map(row => row.status)).toEqual(['pending', 'pending'])
  await button(page, 'Reject waste').click()
  await expect(ticket).toContainText('outlet · rejected')
  await button(page, 'Done').click()
  await prompt(page, 'Approve waste report #1 for batch 1')
  await expect(ticket).toContainText('Wet packet')
  await button(page, 'Approve waste').click()
  await expect(ticket).toContainText('bakery · approved')
  expect((await store.batches.read()).plans[0].waste?.map(row => row.status)).toEqual(['approved', 'rejected'])
  await button(page, 'Done').click()
}

test('narrow pending transfers and waste by number and require the same manual confirmations', async ({ page }) => {
  test.setTimeout(90_000)
  const store = await openBakeryFixture(undefined, () => new Date('2026-12-13T09:00:00Z'))
  const app = buildApp(store, { baseUrl: 'http://127.0.0.1:4000', model: 'default' })
  try {
    await prepare(store)
    await app.register(fastifyStatic, { root: resolve('dist') })
    await page.setViewportSize({ width: 375, height: 740 })
    await page.goto(await app.listen({ host: '127.0.0.1', port: 0 }))
    await cancellation(page, store)
    await waste(page, store)
    await prompt(page, 'Report 2 units as bakery waste from batch 1 because Torn packet')
    await expect(page.getByLabel('Waste location')).toHaveValue('bakery')
    await expect(page.getByLabel('Waste quantity')).toHaveValue('2')
    await expect(page.getByLabel('Reason', { exact: true })).toHaveValue('Torn packet')
    await page.getByLabel('Reason', { exact: true }).fill('Wet packet')
    await expect(button(page, 'Submit waste for review')).toBeDisabled()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toEqual(375)
  } finally { await page.goto('about:blank'); await app.close(); await store.close() }
})
