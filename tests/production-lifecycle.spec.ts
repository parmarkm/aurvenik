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

async function plan(store: Store) {
  return store.batches.save({
    operationId: randomUUID(), productId: 'bread', menuRevision: 0, recipeRevision: 1,
    quantity: 10, manufactured: '2026-12-13', days: 7,
  })
}

async function start(page: Page, prompt: boolean) {
  if (prompt) {
    await ask(page, 'Print batch label #1')
    await expect(page.getByRole('alert')).toContainText('requires confirmed bakery output')
    await ask(page, 'Start batch #1, ready 2026-12-14 18:00 IST')
  } else {
    await openWorkspace(page, 'Batches')
    await button(page, 'View Plan #0001').click()
    await page.getByLabel('Expected ready time (IST)').fill('2026-12-14T18:00')
  }
  await page.getByLabel('Production stage').selectOption('Preparation')
  await button(page, 'Start production').click()
  await expect(page.getByLabel('Actual units produced')).toHaveValue('10')
  await button(page, 'Done').click()
}

async function advance(page: Page, store: Store, prompt: boolean) {
  if (prompt) await ask(page, 'Set batch #1 stage to proofing')
  else {
    await button(page, 'View Plan #0001').click()
    await page.getByLabel('Production stage').selectOption('Proofing')
  }
  const stage = page.getByLabel('Production stage')
  await expect(stage).toHaveValue('Proofing')
  expect((await store.batches.read()).plans[0].production?.stage).toBe('Preparation')
  await stage.selectOption('Baking')
  await button(page, 'Update production').click()
  await expect(page.getByText(/Baking · Expected/)).toBeVisible()
  await button(page, 'Done').click()
  expect((await store.dashboard.read(false)).batches[0].stage).toBe('Baking')
}

async function confirm(page: Page, store: Store, prompt: boolean) {
  if (prompt) await ask(page, 'Record 8 units completed for batch #1, expiry +3 days')
  else {
    await button(page, 'View Plan #0001').click()
    await page.getByLabel('Actual units produced').fill('8')
    await page.getByLabel('Shelf life (days)').fill('3')
  }
  await expect(page.getByLabel('Actual units produced')).toHaveValue('8')
  const expiry = page.getByLabel('Expiry date', { exact: true })
  await expect(expiry).toHaveValue('2026-12-17')
  await expiry.fill('2026-12-13')
  await expect(button(page, 'Confirm output')).toBeDisabled()
  await expiry.fill('2026-12-16')
  await expect(page.getByLabel('Shelf life (days)')).toHaveValue('2')
  expect((await store.batches.read()).plans[0].output).toBeUndefined()
  await button(page, 'Confirm output').click()
  await expect(button(page, 'Print batch label')).toBeVisible()
  await button(page, 'Done').click()
}

async function initialPrint(page: Page, loseResponse: boolean) {
  if (loseResponse) {
    await page.route('**/api/batches/1/label', async route => {
      await route.fetch()
      await route.abort('failed')
    }, { times: 1 })
  }
  await button(page, 'Print batch label').click()
  if (!loseResponse) return
  await expect(button(page, 'Retry label')).toBeVisible()
  await expect(page.locator('html')).not.toHaveAttribute('data-prints')
  await button(page, 'Retry label').click()
}

async function checkLabel(page: Page) {
  const paper = page.locator('[data-print-ticket]')
  await expect(paper).toContainText('8 units produced')
  await expect(paper).toContainText('Wheat flour')
  await expect(paper).toContainText('14 Dec 2026')
  await expect(paper).toContainText('16 Dec 2026')
  await expect(paper).not.toContainText('20 Dec 2026')
  await expect(paper).toContainText('P000001')
  await expect(page.locator('html')).not.toHaveAttribute('data-prints')
  return paper
}

async function label(page: Page, store: Store, prompt: boolean) {
  await page.reload()
  if (prompt) await ask(page, 'Reprint batch label #1')
  else { await openWorkspace(page, 'Batches'); await button(page, 'View Plan #0001').click() }
  const paper = await checkLabel(page)
  await initialPrint(page, prompt)
  await expect(page.getByText('Delivery unconfirmed.', { exact: false })).toBeVisible()
  await button(page, 'Done').click()
  await button(page, 'View Plan #0001').click()
  await button(page, 'Reprint batch label').click()
  await expect(page.locator('html')).toHaveAttribute('data-prints', '2')
  expect((await store.batches.read()).plans[0].labelJob?.attempts).toHaveLength(2)
  expect((await store.stock.read()).bread).toMatchObject({ bakery: 8, outlet: 0 })
  expect(await page.getByRole('dialog').evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true)
  await page.emulateMedia({ media: 'print' })
  await expect(page.getByRole('button')).toHaveCount(0)
  await expect(page.getByText('Original production plan')).toBeHidden()
  await expect(paper).toBeVisible()
}

for (const prompt of [true, false]) {
  test('actual production dates and label survive reload and reprint via ' + (prompt ? 'local prompts' : 'manual forms'), async ({ page }) => {
    test.setTimeout(90_000)
    let now = new Date('2026-12-13T08:00Z')
    const store = await openBakeryFixture(undefined, () => now)
    const app = buildApp(store, prompt ? { baseUrl: 'http://127.0.0.1:1', model: 'default' } : undefined)
    try {
      await plan(store)
      now = new Date('2026-12-14T08:00Z')
      await app.register(fastifyStatic, { root: resolve('dist') })
      await page.addInitScript(() => {
        let prints = 0
        window.print = () => { document.documentElement.dataset.prints = String(++prints) }
      })
      if (prompt) await page.setViewportSize({ width: 375, height: 812 })
      await page.goto(await app.listen({ host: '127.0.0.1', port: 0 }))
      await start(page, prompt)
      await advance(page, store, prompt)
      await confirm(page, store, prompt)
      await label(page, store, prompt)
    } finally { await app.close(); await store.close() }
  })
}
