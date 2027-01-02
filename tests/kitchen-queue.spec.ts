import { expect, test, type Page } from '@playwright/test'
import { button } from './batch-fixture'
import { fits, practice } from './billing-ui'
import { payReviewed, stockCoffee } from './cleared-sale'
import { askOwner, ownerPractice } from './company-fixture'
import { switchToBarista } from './employee-fixture'
import { kitchenOrder, mapCounter, operator } from './hold-cancellation-fixture'
import { openWorkspace } from './workspace'

const endpoint = '/api/holds/kitchen'
const row = (page: Page) => page.getByRole('article', { name: 'KOT #0001' })
const dialog = (page: Page) => page.getByRole('dialog')
const panel = (page: Page) => page.getByRole('region', { name: 'Kitchen queue' })
type Store = Parameters<Parameters<typeof ownerPractice>[1]>[0]

async function hold(store: Store) {
  const order = kitchenOrder('Private label')
  await mapCounter(store)
  await store.holds.hold(order.hold, operator)
  await stockCoffee(store, 6)
  return order
}

async function prepare(page: Page) {
  await openWorkspace(page, 'Dashboard')
  await button(page, 'Kitchen queue').press('Enter')
  await expect(row(page)).toContainText('Received')
  await expect(row(page)).not.toContainText(/₹|Private label/)
  await button(page, 'Start preparation').click()
  await expect(dialog(page)).toContainText('2 × Cappuccino')
  await fits(page)
  await page.keyboard.press('Escape')
  await askOwner(page, 'Start preparing kitchen ticket 1')
  await expect(dialog(page)).toContainText('Revision 0')
  await button(page, 'Confirm start').press('Enter')
  await expect(row(page)).toContainText('Preparing')
  await askOwner(page, 'Mark kitchen ticket 1 ready')
  await button(page, 'Confirm ready').press('Enter')
  await expect(row(page)).toContainText('Waiting for payment')
  await askOwner(page, 'Hand off kitchen ticket 1')
  await expect(panel(page).getByRole('alert')).toContainText('unavailable')
  await expect(button(page, 'Hand off')).toHaveCount(0)
  await fits(page)
}

async function interceptHandoff(page: Page) {
  const writes: string[] = []
  await page.route('**' + endpoint, async route => {
    if (route.request().method() !== 'PUT') return route.continue()
    writes.push(route.request().postData()!)
    if (writes.length > 1) return route.continue()
    expect((await route.fetch()).ok()).toBeTruthy()
    await route.abort()
  })
  return writes
}

async function loseHandoff(page: Page) {
  const writes = await interceptHandoff(page)
  await button(page, 'Hand off').click()
  await expect(dialog(page)).toContainText('physical exchange')
  await button(page, 'Cancel').click()
  await askOwner(page, 'Hand off kitchen ticket 1')
  await expect(dialog(page)).toContainText('physical exchange')
  expect(writes).toEqual([])
  await button(page, 'Confirm handoff').press('Enter')
  await expect(dialog(page)).toContainText('Do not release again')
  await button(page, 'Check later').click()
  await expect(panel(page)).toHaveCount(0)
  await page.reload()
  await askOwner(page, 'Show kitchen queue')
  await expect(dialog(page)).toContainText('Do not release again')
  await button(page, 'Retry same confirmation').click()
  await expect(panel(page)).toContainText('No open tickets')
  expect(writes).toEqual([writes[0], writes[0]])
}

test('OB-02F F1 F3 F4 · manual and local prompts, unpaid refusal and recovering one lost handoff', async ({ page }) => {
  await ownerPractice(page, async store => {
    const { basket } = await hold(store)
    await page.setViewportSize({ width: 375, height: 740 })
    await expect(button(page, 'Kitchen queue')).toHaveCount(0)
    await prepare(page)
    await payReviewed(store, basket, operator)
    await button(page, 'Refresh kitchen queue').click()
    await expect(button(page, 'Hand off')).toBeVisible()
    await page.setViewportSize({ width: 768, height: 960 })
    await fits(page)
    await loseHandoff(page)
    await page.getByLabel('Kitchen ticket number').fill('0001')
    await button(page, 'Check ticket').press('Enter')
    await expect(row(page)).toContainText('Handed over')
    await expect(row(page)).toContainText('IST')
    await expect(button(page, 'Hand off')).toHaveCount(0)
    await fits(page)
  })
})

test('OB-02F F2 F4 · stale review, revised instructions and cancellation stop work', async ({ page }) => {
  await ownerPractice(page, async store => {
    const { amendment, cancel } = await hold(store)
    await page.setViewportSize({ width: 1366, height: 768 })
    await askOwner(page, 'Show kitchen ticket 1')
    await button(page, 'Start preparation').click()
    await store.holds.amend(amendment, operator)
    await button(page, 'Confirm start').click()
    await expect(panel(page).getByRole('alert')).toContainText('no longer valid')
    await expect(row(page)).toContainText('1 × Cappuccino')
    await expect(row(page)).toContainText('Amended ticket')
    await store.holds.cancelHeldOrder(cancel(1), operator)
    await button(page, 'Refresh kitchen queue').click()
    await expect(panel(page).getByRole('alert')).toContainText('cancellations')
    await expect(row(page)).toHaveCount(0)
    await fits(page)
  })
})

test('OB-02F F2 F4 · changed service at payment returns to received and cashier cannot start work', async ({ page }) => {
  await practice(page, async team => {
    const { hold, basket } = kitchenOrder()
    await team.store.holds.hold(hold, operator)
    await askOwner(page, 'Start preparing kitchen ticket 1')
    await button(page, 'Confirm start').click()
    await expect(row(page)).toContainText('Preparing')
    await payReviewed(team.store, { ...basket, service: 'Takeaway' }, operator)
    await switchToBarista(page, team.barista)
    await askOwner(page, 'Show kitchen queue')
    await expect(row(page)).toContainText('Received')
    await expect(row(page)).toContainText('Takeaway')
    await expect(row(page)).toContainText('Order changed at payment')
    await expect(button(page, 'Start preparation')).toHaveCount(0)
    await page.getByLabel('Dashboard instructions').fill('Start preparing kitchen ticket 1')
    await button(page, 'Show results').click()
    await expect(page.getByRole('alert')).toContainText('assignment')
    await expect(dialog(page)).toHaveCount(0)
  })
})
