import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import { button } from './batch-fixture'
import { choice, compare, main, practice } from './billing-ui'
import { walkIn } from './billingFixture'
import { payReviewed } from './cleared-sale'
import { askOwner } from './company-fixture'
import { field, switchToBarista } from './employee-fixture'
import { openWorkspace } from './workspace'

const dialog = (page: Page) => page.getByRole('dialog')
const number = (page: Page) => field(page, 'Receipt number')
const reviewCredit = (page: Page) => button(page, 'Review credit · ₹120.00').press('Enter')
const approve = (page: Page) => button(page, 'Approve credit · ₹120.00').press('Enter')
const payout = (page: Page) => button(page, 'Review payout · ₹120.00').press('Enter')
const confirm = (page: Page) => button(page, 'Confirm returned · ₹120.00').press('Enter')

async function openReturns(page: Page) {
  await openWorkspace(page, 'Sales')
  await button(page, 'Sale returns').press('Enter')
}

async function lookup(page: Page) {
  await number(page).fill('#0001')
  await number(page).press('Enter')
}

async function review(page: Page) {
  await choice(page, 'Reason').selectOption('quality')
  await choice(page, 'Items returned').selectOption('quarantined')
  await reviewCredit(page)
  await compare(page, ['Cappuccino', 'Tax ₹5.71', 'Quality issue', 'All items returned and set aside'], dialog(page))
}

async function retryLostPayout(page: Page) {
  const commands: string[] = []
  await page.route('**/api/sale-returns', async route => {
    if (route.request().method() !== 'PUT') return route.continue()
    commands.push(route.request().postData()!)
    if (commands.length > 1) return route.continue()
    expect((await route.fetch()).ok()).toBe(true)
    await route.abort('connectionreset')
  })
  await confirm(page)
  await expect(main(page)).toContainText('Do not pay again')
  await page.reload()
  await openReturns(page)
  await compare(page, ['Do not pay again', 'Refund recorded'], main(page))
  await button(page, 'Retry saved confirmation').press('Enter')
  await expect(button(page, 'Retry saved confirmation')).toHaveCount(0)
  await expect(main(page)).toContainText('Refund recorded')
  expect(commands).toEqual([commands[0], commands[0]])
}

test('OB-03G G4 · phone · explicit receipt, cancel, owner credit, manual barista payout and recovery', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 790 })
  await practice(page, async team => {
    await team.save({ kind: 'issue', order: walkIn(team.cafe.id) })
    await askOwner(page, 'Review the reversal for this bill')
    await expect(number(page)).toHaveValue('')
    await expect(choice(page, 'Reason')).toHaveCount(0)
    await lookup(page)
    await review(page)
    await page.keyboard.press('Escape')
    await expect(dialog(page)).toHaveCount(0)
    expect(await team.store.saleReturns.pending(team.owner)).toEqual([])
    await reviewCredit(page)
    await approve(page)
    await compare(page, ['Return approved', 'Credit notes', 'Cash ₹120.00'], main(page))
    await switchToBarista(page, team.barista)
    await openReturns(page)
    await page.getByRole('button', { name: /Receipt #0001/ }).press('Enter')
    await payout(page)
    await expect(dialog(page)).toContainText('Aurvenik does not send money')
    await retryLostPayout(page)
    await openWorkspace(page, 'Night close')
    await expect(page.getByLabel('Collections by payment method')).toContainText('Cash refunded₹120')
  })
})

async function checkSplit(page: Page) {
  await askOwner(page, 'Show sale return for receipt 2')
  await expect(main(page)).toContainText('Owner approval is required')
  await expect(choice(page, 'Reason')).toHaveCount(0)
  await askOwner(page, 'Record refund for receipt 1')
  const reference = field(page, 'Digital reference')
  await payout(page)
  await expect(reference).toBeFocused()
  await reference.fill('REF-1')
  await payout(page)
  await compare(page, ['Card ₹60.00', 'UPI ₹20.00', 'Cash ₹40.00', 'REF-1'], dialog(page))
  await button(page, 'Cancel').click()
  await expect(reference).toHaveValue('REF-1')
  await payout(page)
  await confirm(page)
  await compare(page, ['Refund recorded', 'Digital reference REF-1'], main(page))
  await expect(button(page, 'Review payout · ₹120.00')).toHaveCount(0)
  await askOwner(page, 'Show sale returns')
  await compare(page, ['No approved refunds'], main(page))
}

test('OB-03G G4 · desktop and tablet · bill first, manual approval, prompt for split payout', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 })
  await practice(page, async team => {
    const { store, owner, cafe } = team
    const { policy } = await team.read()
    const mapping = { ...policy!.mapping, card: 'AR.CARD', upi: 'AR.UPI' }
    await team.save({ kind: 'setup', policy: { ...policy!, mapping } })
    const items = [{ productId: 'coffee', quantity: 1 }]
    const tender = { cash: 4000, upi: 2000, card: 6000 }
    await payReviewed(store, { operationId: randomUUID(), service: 'Dine in', items, tender }, owner.username)
    await openReturns(page)
    await lookup(page)
    await expect(main(page)).toContainText('Bill a receipt')
    await team.save({ kind: 'issue', order: { ...walkIn(cafe.id), receipt: 1 } })
    await lookup(page)
    await review(page)
    await approve(page)
    await expect(main(page)).toContainText('Return approved')
    await team.save({ kind: 'issue', order: walkIn(cafe.id) })
    await switchToBarista(page, team.barista)
    await page.setViewportSize({ width: 768, height: 1024 })
    await checkSplit(page)
  })
})
