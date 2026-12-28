import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import { button } from './batch-fixture'
import { choice, fits, main, practice } from './billing-ui'
import { askOwner } from './company-fixture'
import { field, switchToBarista } from './employee-fixture'
import { fundedBooking, type RefundSample } from './refundFixture'
import { openWorkspace } from './workspace'

const workspace = 'Pre-order refunds'

async function openRefunds(page: Page) {
  await openWorkspace(page, 'Sales')
  await button(page, workspace).click()
}
const pendingMessage = 'Confirmation pending. Retry the saved request'
const panel = (page: Page) => page.getByRole('dialog')
const route = '**/api/preorder-refunds/record'

async function cancelled(team: RefundSample, method: 'cash' | 'upi') {
  const { booking } = await fundedBooking(team, method)
  await team.save({ kind: 'cancel', original: booking.id, reason: 'Cancelled for practice' })
  return booking.revision
}

async function reviewApproval(page: Page, method: string, alternative = false) {
  await button(page, 'Approve refund').click()
  await expect(choice(page, 'Refund method')).toHaveValue(method)
  await field(page, 'Refund reason').fill('Booking cancelled')
  if (alternative) {
    await choice(page, 'Refund method').selectOption('cash')
    await field(page, 'Reason for different method').fill('Customer requested cash')
  }
  await button(page, 'Review refund approval').click()
  await fits(page)
}

async function reviewPayout(page: Page) {
  await button(page, 'Record refund').click()
  await field(page, 'Payment reference (optional)').fill('TEST-21')
  await button(page, 'Review refund payout').click()
  await expect(panel(page)).toContainText('TEST-21')
  await fits(page)
}

async function retryPayout(page: Page) {
  const ids: string[] = []
  await page.route(route, async request => {
    ids.push(request.request().postDataJSON().id)
    if (ids.length > 1) return request.continue()
    expect((await request.fetch()).ok()).toBe(true)
    await request.abort('connectionreset')
  })
  await button(page, 'Confirm money returned').click()
  await expect(button(page, 'Retry refund confirmation')).toBeEnabled()
  await page.reload()
  await openRefunds(page)
  await expect(panel(page)).toContainText(pendingMessage)
  await button(page, 'Retry refund confirmation').click()
  await expect(main(page)).toContainText('Refund recorded.')
  expect(ids).toEqual([ids[0], ids[0]])
}

test('PAY-04A–D · prompt to approve and manual payout to recover on a phone-width screen', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 790 })
  await practice(page, async team => {
    const revision = await cancelled(team, 'cash')
    await askOwner(page, 'Approve advance refund for pre-order B' + revision)
    await reviewApproval(page, 'cash')
    expect((await team.store.refunds.read(team.owner))[0].approval).toBeUndefined()
    await button(page, 'Confirm refund approval').click()
    await expect(main(page)).toContainText('Refund approved.')
    await switchToBarista(page, team.barista)
    await openRefunds(page)
    await expect(button(page, 'Approve refund')).toHaveCount(0)
    await expect(main(page)).not.toContainText('Practice Buyer')
    await reviewPayout(page)
    expect((await team.store.closing.view(false)).preview.cash).toBe(20000)
    await retryPayout(page)
    await expect(main(page)).toContainText('Reference TEST-21')
    await openWorkspace(page, 'Night close')
    await expect(page.getByLabel('Collections by payment method')).toContainText('Cash refunded₹200')
    await expect(page.getByLabel('Collections by payment method')).toContainText('Total collected · 0 paid orders₹200')
    expect((await team.store.closing.view(false)).preview.cash).toBe(0)
  })
})

async function switchToChef(page: Page, team: RefundSample & { owner: { username: string } }) {
  const password = randomUUID()
  const { revision } = await team.store.directory.read()
  await team.store.directory.save({
    revision, operationId: randomUUID(), username: 'chef', role: 'executive-chef', active: true, password,
  }, team.owner.username)
  await button(page, 'Switch account').click()
  await choice(page, 'Account').selectOption('chef')
  await field(page, 'Password').fill(password)
  await button(page, 'Switch and continue').click()
  await expect(page.getByTitle('chef · Executive Chef')).toBeVisible()
}

test('PAY-04A/D · Executive Chef approves a tender exception and barista opens its payout using AI', async ({ page }) => {
  await practice(page, async team => {
    const revision = await cancelled(team, 'upi')
    await switchToChef(page, team)
    await openWorkspace(page, workspace)
    await expect(main(page)).not.toContainText('Today’s sales')
    await reviewApproval(page, 'upi', true)
    await expect(panel(page)).toContainText('Method exception: Customer requested cash')
    await button(page, 'Confirm refund approval').click()
    await expect(main(page)).toContainText('Refund approved.')
    await expect(button(page, 'Record refund')).toHaveCount(0)
    await switchToBarista(page, team.barista)
    await askOwner(page, 'Record advance refund for pre-order B' + revision)
    await reviewPayout(page)
    await expect(panel(page)).toContainText('₹200.00 by CASH')
    await button(page, 'Confirm money returned').click()
    await expect(main(page)).toContainText('Refund recorded.')
    expect((await team.store.closing.view(false)).preview).toMatchObject({
      cash: -20000, tenders: { upi: 20000 }, refunds: { cash: 20000, upi: 0, card: 0, count: 1 },
    })
  })
})
