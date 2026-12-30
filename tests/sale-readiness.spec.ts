import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'
import fastifyStatic from '@fastify/static'
import { expect, test, type Page } from '@playwright/test'
import { openStore } from '../server/store'
import { button } from './batch-fixture'
import { choice, practice, preview } from './billing-ui'
import { stockCoffee } from './cleared-sale'
import { buildSignedInApp } from './fixture-app'
import { ask } from './practice-day/setup'

type Store = Awaited<ReturnType<typeof openStore>>
const charge = 'Can I charge this order?'
const ready = 'Ready for payment'

async function counter(page: Page, use: (store: Store) => Promise<void>) {
  const store = await openStore()
  const app = buildSignedInApp(store)
  try {
    await app.register(fastifyStatic, { root: resolve('dist') })
    await page.goto(await app.listen({ host: '127.0.0.1', port: 0 }))
    await button(page, 'Add Cappuccino').click()
    await expect(button(page, 'Remove Cappuccino')).toBeEnabled()
    await use(store)
  } finally {
    await app.close()
    await store.close()
  }
}

function evidence(page: Page) {
  const claims: string[] = []
  const payments: string[] = []
  const model: string[] = []
  page.on('request', request => {
    const path = new URL(request.url()).pathname
    if (path.endsWith('/claim')) claims.push(request.postDataJSON().reviewRef)
    if (path === '/api/checkout') payments.push(request.postDataJSON().reviewRef)
    if (path === '/api/assistant/order') model.push(path)
  })
  return { claims, payments, model }
}

async function checkDialog(page: Page, name: string) {
  const dialog = page.getByRole('dialog', { name, exact: true })
  await expect(dialog).toContainText('Cappuccino')
  await expect(dialog).toContainText('₹120')
  expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true)
  await test.info().attach(name, { body: await dialog.screenshot(), contentType: 'image/png' })
}

async function blockedChecks(page: Page) {
  await button(page, 'Charge').press('Enter')
  await checkDialog(page, 'Payment paused')
  await expect(page.getByRole('alert')).toContainText('Recipe missing')
  await button(page, 'Back to basket').press('Enter')
  await page.setViewportSize({ width: 375, height: 740 })
  await ask(page, charge)
  await checkDialog(page, 'Payment paused')
  await expect(button(page, 'Confirm cash')).toHaveCount(0)
  await expect(page.getByRole('alert')).toContainText('Recipe missing')
  await page.route('**/api/checkout/readiness', route => route.abort(), { times: 1 })
  await button(page, 'Check again').press('Enter')
  await expect(page.getByRole('alert')).toContainText('could not be checked')
  await expect(button(page, 'Confirm cash')).toHaveCount(0)
}

test('OB-02C-01/08 · manual, local prompt and keyboard recheck show one safe result, then charge once', async ({ page }) => {
  await counter(page, async store => {
    const { claims, payments, model } = evidence(page)
    await blockedChecks(page)
    await stockCoffee(store, 1)
    await button(page, 'Check again').press('Enter')
    await checkDialog(page, ready)
    await page.keyboard.press('Escape')
    await ask(page, 'Check this basket again.')
    await checkDialog(page, ready)
    expect(claims).toEqual([])
    expect(payments).toEqual([])
    expect(model).toEqual([])
    await button(page, 'Charge').press('Enter')
    await button(page, 'Confirm cash').press('Enter')
    await expect(page.getByRole('dialog')).toContainText('Payment complete')
    expect(claims).toEqual([expect.stringMatching(/^[a-f0-9]{64}$/)])
    expect(payments).toEqual(claims)
    expect(await store.today()).toMatchObject({ count: 1, total: 12000 })
  })
})

async function holdAndResume(page: Page) {
  await button(page, 'Held orders').click()
  await page.getByLabel('Order label').fill('Table 4')
  await button(page, 'Hold order').click()
  await button(page, 'Held orders').click()
  await button(page, 'Resume Table 4').click()
  await button(page, 'Resume order').click()
  await expect(button(page, 'Charge')).toBeEnabled()
}

test('OB-02C-02/06 · held prompt requires the selected ticket, rechecks on payment, protects unpaid hold', async ({ page }) => {
  await counter(page, async store => {
    await stockCoffee(store, 2)
    await holdAndResume(page)
    const { claims, payments, model } = evidence(page)
    await ask(page, 'Recheck the order for Table 5.')
    await expect(page.getByRole('alert')).toContainText('matching held order')
    await ask(page, 'Recheck the order for Table 4.')
    await checkDialog(page, ready)
    expect(claims).toEqual([])
    await button(page, 'Charge').click()
    await expect(button(page, 'Confirm cash')).toBeVisible()
    await store.recipes.save({ productId: 'coffee', revision: 1, menuRevision: 0, operationId: randomUUID(),
      change: { action: 'yield', units: 2 } })
    await button(page, 'Confirm cash').click()
    await expect(page.getByRole('dialog')).toContainText('Owner review required')
    await expect(page.getByRole('dialog')).toContainText('Check any payment already received')
    expect((await store.holds.list()).map(row => row.label)).toEqual(['Table 4'])
    expect(claims).toEqual([expect.stringMatching(/^[a-f0-9]{64}$/)])
    expect(payments).toEqual(claims)
    expect(model).toEqual([])
    expect((await store.today()).count).toBe(0)
  })
})

test('OB-02C-07/08 · Billing local request previews the open draft and cannot confirm it', async ({ page }) => {
  await practice(page, async ({ store }) => {
    await ask(page, 'Prepare a retail invoice for 2 Cappuccino')
    await expect(choice(page, 'Product 1')).toHaveValue('coffee')
    await choice(page, 'Supply 1').selectOption('restaurant')
    await ask(page, 'Check whether I can issue this order.')
    await expect(preview(page)).toContainText('Cappuccino')
    await expect(preview(page)).toContainText('Approval pending')
    await ask(page, 'Check whether I can issue this order.')
    await expect(button(page, 'Confirm changes')).toBeEnabled()
    expect((await store.today()).count).toBe(0)
    await button(page, 'Edit draft').click()
    await button(page, 'Review changes').click()
    await expect(preview(page)).toContainText('Cappuccino')
    expect((await store.today()).count).toBe(0)
  })
})
