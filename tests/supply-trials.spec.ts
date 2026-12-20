import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import { button } from './batch-fixture'
import { askOwner } from './company-fixture'
import { field, type Team } from './employee-fixture'
import {
  actor, book, choice, code, confirm, delivery, dialog, fitsPhone, retry, review, supplier, supplyPractice,
} from './supply-fixture'

async function defaults(page: Page) {
  await askOwner(page, 'Set purchase defaults for ING-0001 at BAK')
  await expect(choice(page, 'Material')).toHaveValue(code)
  await field(page, 'Grade').fill('Premium')
  await field(page, 'Condition').fill('Dry')
  await field(page, 'Usable recovery (%)').fill('90')
  await field(page, 'Allowance (%)').fill('5')
  await field(page, 'Pack size').fill('100 g')
  await field(page, 'Reserve').fill('1 g')
  await field(page, 'Pack price').fill('40.26')
  await review(page)
  await button(page, 'Edit').click()
  await expect(field(page, 'Usable recovery (%)')).toHaveValue('90')
  await review(page)
  await confirm(page, 'Purchase defaults')
}

async function staleDelivery(page: Page, { store, mapping }: Team) {
  await delivery(page, 'OLD', '10 kg')
  const date = await field(page, 'Delivery date').inputValue()
  await review(page)
  await store.supply.save({
    operationId: randomUUID(), revision: 1, siteId: mapping.bakeryId,
    change: { action: 'delivery', supplier, code, reference: 'NEW', date, lot: 'L2', accepted: 500, damaged: 0 },
  }, actor)
  await button(page, 'Confirm changes').click()
  await expect(page.getByRole('alert')).toContainText('Site stock changed')
  await button(page, 'Reload site stock').click()
  await expect(button(page, 'Confirm changes')).toHaveCount(0)
}

test('PUR-01,05,08 estimate prepared versus gross, cancel a draft and refuse stale approval', async ({ page }) => {
  await supplyPractice(page, async team => {
    await defaults(page)
    await askOwner(page, 'Calculate gross pick for 111 g of ING-0001 at BAK')
    await expect(field(page, 'Material code')).toHaveValue(code)
    await expect(field(page, 'Prepared quantity')).toHaveValue('111 g')
    await expect(dialog(page)).toContainText('123.334 g')
    await expect(dialog(page)).toContainText('80.52')
    await button(page, 'Close estimate').click()
    await delivery(page, 'DN-1', '10 kg', true)
    await review(page)
    await button(page, 'Cancel').click()
    const initial = await book(team)
    expect(initial.lots).toHaveLength(0)
    expect(initial.entries).toMatchObject([{ change: { action: 'spec', recoveryBps: 9000, packPrice: 4026 } }])
    await staleDelivery(page, team)
    const saved = await book(team)
    expect(saved.entries).toHaveLength(2)
    expect(saved.lots).toMatchObject([{ siteId: team.mapping.bakeryId, available: 500 }])
    await askOwner(page, 'Show site stock at CAF')
    await expect(choice(page, 'Site')).toHaveValue(team.mapping.outletId)
    await expect(page.getByRole('main')).not.toContainText('L2')
  })
})

async function issueByPrompt(page: Page, team: Team) {
  await delivery(page, 'DN-1', '2 g', true)
  await fitsPhone(page)
  await review(page)
  await confirm(page, 'Receive delivery')
  const receiptId = (await book(team)).entries[0].operationId
  await askOwner(page, 'Issue 1 g of ING-0001 for trial RUN-1 at BAK')
  await expect(choice(page, 'Available lot')).toHaveValue(receiptId)
  await expect(field(page, 'Trial reference')).toHaveValue('RUN-1')
  await expect(field(page, 'Issue quantity')).toHaveValue('1 g')
  await field(page, 'Reason').fill('Test a new blend')
  await field(page, 'Issue quantity').fill('2.001 g')
  await button(page, 'Review changes').click()
  await expect(dialog(page).getByRole('alert')).toContainText('exceeds available stock')
  await field(page, 'Issue quantity').fill('1 g')
  await review(page)
  await fitsPhone(page)
  await confirm(page, 'Issue for trial')
  const { entries, lots } = await book(team)
  expect(lots).toMatchObject([{ receiptId, available: 1000 }])
  return { receiptId, issueId: entries[1].operationId }
}

async function closeManually(page: Page, issueId: string) {
  await button(page, 'Reconcile trial').click()
  await choice(page, 'Open issue').selectOption(issueId)
  await field(page, 'Returned quantity').fill('0.25 g')
  await field(page, 'Discarded quantity').fill('0.15 g')
  await field(page, 'Reason').fill('Sealed portion returned')
  await button(page, 'Review changes').click()
  await expect(dialog(page).getByRole('alert')).toBeVisible()
  await expect(button(page, 'Confirm changes')).toHaveCount(0)
  await field(page, 'Safe to return').check()
  await review(page)
  await expect(dialog(page)).toContainText('750 mg')
  await expect(dialog(page)).toContainText('150 mg')
  await fitsPhone(page)
  await retry(page, 'Reconcile trial')
}

async function abandon(page: Page, receiptId: string) {
  await button(page, 'Issue for trial').click()
  await choice(page, 'Available lot').selectOption(receiptId)
  await field(page, 'Trial reference').fill('RUN-2')
  await field(page, 'Issue quantity').fill('0.5 g')
  await field(page, 'Reason').fill('Second blend')
  await review(page)
  await confirm(page, 'Issue for trial')
  await askOwner(page, 'Reconcile trial RUN-2 at BAK')
  await expect(dialog(page)).toContainText('500 mg')
  await field(page, 'Returned quantity').fill('500 mg')
  await field(page, 'Trial cancelled').check()
  await field(page, 'Safe to return').check()
  await field(page, 'Reason').fill('Trial cancelled before opening')
  await review(page)
  await confirm(page, 'Reconcile trial')
}

test('PUR-06,07,08,09 mobile trial usage includes discard and replay restores the safe return only once', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await supplyPractice(page, async team => {
    const { receiptId, issueId } = await issueByPrompt(page, team)
    await closeManually(page, issueId)
    const closed = await book(team)
    expect(closed.entries).toHaveLength(3)
    expect(closed.entries[2].change).toMatchObject({ action: 'reconcile', issueId, returned: 250, discarded: 150 })
    expect(closed.lots).toMatchObject([{ receiptId, remaining: 1250, available: 1250 }])
    await abandon(page, receiptId)
    const { entries, lots } = await book(team)
    expect(entries).toHaveLength(5)
    expect(entries[3].change).toMatchObject({ action: 'issue', receiptId, quantity: 500 })
    expect(entries[4].change).toMatchObject({ action: 'reconcile', cancelled: true, returned: 500 })
    expect(lots).toEqual(closed.lots)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
  })
})
