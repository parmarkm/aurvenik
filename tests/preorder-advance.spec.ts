import { expect, test, type Page } from '@playwright/test'
import { advanceBooking } from './advanceFixture'
import { button } from './batch-fixture'
import { choice, confirm, fits, main, practice, preview, review } from './billing-ui'
import { askOwner } from './company-fixture'
import { field, switchToBarista } from './employee-fixture'
import { openWorkspace } from './workspace'

const advance = '**/api/preorder-advances'
const panel = (page: Page) => page.getByRole('dialog', { name: 'Pre-order advances' })

async function reviewReceipt(page: Page) {
  await button(page, 'Review advance').press('Enter')
  await expect(panel(page)).toContainText('Remaining ₹300.00')
  await expect(button(page, 'Confirm advance received')).toBeEnabled()
  await fits(page)
}

async function lostReply(page: Page) {
  const ids: string[] = []
  await page.route(advance, async route => {
    if (route.request().method() !== 'PUT') return route.continue()
    ids.push(route.request().postDataJSON().id)
    if (ids.length > 1) return route.continue()
    expect((await route.fetch()).ok()).toBe(true)
    await route.abort('connectionreset')
  })
  await button(page, 'Confirm advance received').click()
  await expect(button(page, 'Retry advance')).toBeEnabled()
  await page.reload()
  await openWorkspace(page, 'Sales')
  await button(page, 'Pre-order advances').click()
  await expect(panel(page)).toContainText('Confirmation pending · ₹200.00 by CASH')
  await button(page, 'Retry advance').click()
  await expect(panel(page)).toContainText('Recorded ₹200.00')
  expect(ids).toHaveLength(2)
  expect(ids[0]).toBe(ids[1])
}

test('PAY-03B/D · a cashier approves a prompted advance and recovers its result after reload', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 790 })
  await practice(page, async team => {
    const booking = await advanceBooking(team)
    await switchToBarista(page, team.barista)
    await askOwner(page, 'Record a ₹200 advance for pre-order ' + booking.revision)
    await expect(field(page, 'Amount (₹)')).toHaveValue('200.00')
    await expect(choice(page, 'Pre-order')).toHaveValue(booking.id)
    await reviewReceipt(page)
    expect((await team.store.closing.view(false)).preview.cash).toBe(0)
    await lostReply(page)
    await panel(page).getByRole('button', { name: 'Close' }).click()
    await openWorkspace(page, 'Night close')
    await expect(page.getByLabel('Collections by payment method')).toContainText('Advances received · 1')
    await expect(page.getByLabel('Collections by payment method').locator('dd').first()).toHaveText('₹200')
    expect(await team.store.today()).toMatchObject({ count: 0, total: 0 })
  })
})

async function configure(page: Page) {
  await askOwner(page, 'Configure billing terms')
  await field(page, 'Customer advances').fill('AR.ADVANCE')
  await choice(page, 'Advance due').selectOption('before-pickup')
  await review(page)
  await expect(main(page)).toContainText('AR.ADVANCE · liability')
  await confirm(page, 2)
}

async function collect(page: Page, booking: string) {
  await openWorkspace(page, 'Sales')
  await button(page, 'Pre-order advances').click()
  await choice(page, 'Pre-order').selectOption(booking)
  await field(page, 'Amount (₹)').fill('200')
  await reviewReceipt(page)
  await button(page, 'Confirm advance received').click()
  await expect(panel(page)).toContainText('Recorded ₹200.00')
  await panel(page).getByRole('button', { name: 'Close' }).click()
}

test('PAY-03A/C · Owner configures the liability, then fulfils and checks the original applied advance', async ({ page }) => {
  await practice(page, async team => {
    await configure(page)
    const booking = await advanceBooking(team, 'cash', false)
    await collect(page, booking.id)
    await askOwner(page, 'Fulfil pre-order ' + booking.revision)
    await review(page)
    await expect(preview(page)).toContainText('₹500.00')
    await expect(preview(page)).toContainText('Advance applied')
    await expect(preview(page)).toContainText('₹200.00')
    await expect(preview(page)).toContainText('Balance due')
    await expect(preview(page)).toContainText('₹300.00')
    await confirm(page, booking.revision + 1)
    expect(await team.store.today()).toMatchObject({ count: 1, total: 50000, sales: [{ advance: 20000 }] })
    expect((await team.store.closing.view(false)).preview).toMatchObject({ cash: 50000, orders: 1, advanceCollected: 20000 })
  })
})
