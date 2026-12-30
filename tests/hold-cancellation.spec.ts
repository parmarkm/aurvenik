import { resolve } from 'node:path'
import fastifyStatic from '@fastify/static'
import { expect, test, type Page } from '@playwright/test'
import { openStore } from '../server/store'
import { buildSignedInApp } from './fixture-app'
import { kitchenOrder, mapCounter, operator } from './hold-cancellation-fixture'
import { ask } from './practice-day/setup'

type Store = Awaited<ReturnType<typeof openStore>>
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const paper = (page: Page) => page.locator('[data-print-ticket]')
const review = 'Review kitchen cancellation for Table 4'
const confirm = 'Confirm cancellation'

async function practice(page: Page, scenario: (store: Store) => Promise<void>) {
  const store = await openStore()
  const app = buildSignedInApp(store)
  try {
    await mapCounter(store)
    await app.register(fastifyStatic, { root: resolve('dist') })
    await page.goto(await app.listen({ host: '127.0.0.1', port: 0 }))
    await scenario(store)
  } finally {
    await app.close()
    await store.close()
  }
}

async function checkReview(page: Page) {
  const dialog = page.getByRole('dialog', { name: 'Review kitchen cancellation' })
  for (const expected of ['CAF', 'Table 4', 'Revision 1', '1 × Cappuccino', 'Reserved units', 'Contact the kitchen']) {
    await expect(dialog).toContainText(expected)
  }
  await expect(button(page, confirm)).toBeEnabled()
}

async function lostReply(page: Page) {
  const writes: string[] = []
  page.on('request', req => {
    if (req.url().endsWith('/api/holds/cancel')) writes.push(req.postData()!)
  })
  await page.route('**/api/holds/cancel', async route => {
    const result = await route.fetch()
    expect(result.ok(), await result.text()).toBeTruthy()
    await route.abort()
  }, { times: 1 })
  await button(page, confirm).press('Enter')
  await expect(button(page, 'Retry cancellation')).toBeVisible()
  await page.reload()
  await button(page, 'Retry cancellation').click()
  await expect(paper(page)).toContainText('Through revision 1')
  expect(writes).toEqual([writes[0], writes[0]])
}

async function printNotice(page: Page) {
  await page.evaluate(() => { window.print = () => { throw new Error('offline') } })
  await button(page, 'Print cancellation').click()
  await expect(page.getByRole('alert')).toContainText('printer queue')
  await page.evaluate(() => {
    window.print = () => { document.documentElement.dataset.notice = document.querySelector('[data-print-ticket]')?.textContent ?? '' }
  })
  await button(page, 'Print cancellation').click()
  await expect(page.locator('html')).toHaveAttribute('data-notice', /CANCEL KOT .*Stop all preparation/)
  const preview = await paper(page).innerText()
  expect(preview).not.toMatch(/Table 4|Cappuccino|₹|×/)
  await page.emulateMedia({ media: 'print' })
  await expect(paper(page)).toBeVisible()
  await expect(button(page, 'Print cancellation')).toBeHidden()
  await page.emulateMedia({ media: 'screen' })
  return preview
}

async function lookup(page: Page, number: number, preview: string) {
  await ask(page, 'Show kitchen cancellation for ticket ' + number)
  await expect(paper(page)).toContainText('Through revision 1')
  expect(await paper(page).innerText()).toBe(preview)
  await button(page, 'Close').click()
  await button(page, 'Held orders').click()
  await button(page, 'Cancellations').click()
  await page.getByLabel('KOT number at this outlet').fill(String(number).padStart(4, '0'))
  await button(page, 'Show cancellation').press('Enter')
  await expect(paper(page)).toContainText('Through revision 1')
  expect(await paper(page).innerText()).toBe(preview)
}

test('OB-02B amended ticket, switch to local AI, recover one lost confirmation and reprint by either path', async ({ page }) => {
  await practice(page, async store => {
    const { hold, amendment, orderId } = kitchenOrder()
    await store.holds.hold(hold, operator)
    await store.holds.amend(amendment, operator)
    const { number } = await store.holds.ticket(orderId)
    await button(page, 'Held orders').click()
    await button(page, 'Discard Table 4').click()
    await checkReview(page)
    await button(page, 'Back').click()
    await button(page, 'Close').click()
    await ask(page, review)
    await checkReview(page)
    await lostReply(page)
    const preview = await printNotice(page)
    await button(page, 'Close').click()
    await lookup(page, number, preview)
  })
})

test('OB-02B mobile local discard, stale review, then manual recovery and original ticket', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 })
  await practice(page, async store => {
    const { hold, amendment } = kitchenOrder()
    await store.holds.hold(hold, operator)
    await ask(page, 'Discard Table 4')
    await expect(page.getByRole('dialog')).toContainText('Revision 0')
    await store.holds.amend(amendment, operator)
    await button(page, confirm).click()
    await expect(page.getByRole('alert')).toContainText('changed')
    await expect(button(page, confirm)).toBeHidden()
    await button(page, 'Close').click()
    await store.holds.hold(kitchenOrder('Terrace').hold, operator)
    await button(page, 'Held orders').click()
    await button(page, 'Discard Terrace').click()
    await button(page, confirm).click()
    await expect(paper(page)).toContainText('Through revision 0')
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
  })
})

test('OB-02B refuses a mixed request, unsaved changes and printing an order cancelled elsewhere', async ({ page }) => {
  await practice(page, async store => {
    const { hold, cancel } = kitchenOrder()
    await store.holds.hold(hold, operator)
    await button(page, 'Held orders').click()
    await page.getByLabel('Held order instructions').fill('Discard Table 4 and Table 5')
    await button(page, 'Review request').click()
    await expect(page.getByRole('alert')).toContainText('Choose one')
    await button(page, 'Resume Table 4').click()
    await button(page, 'Resume order').click()
    await button(page, 'Decrease Cappuccino').click()
    await button(page, 'Held orders').click()
    await button(page, 'Discard Table 4').click()
    await expect(page.getByRole('dialog')).toContainText('unsaved changes')
    await expect(button(page, confirm)).toBeHidden()
    await button(page, 'Close').click()
    await button(page, 'Held orders').click()
    await button(page, 'Kitchen ticket for Table 4').click()
    await expect(paper(page)).toContainText('2 × Cappuccino')
    await store.holds.cancelHeldOrder(cancel(), operator)
    await button(page, 'Print ticket').click()
    await expect(paper(page)).toBeHidden()
    await expect(button(page, 'Print ticket')).toBeHidden()
  })
})
