import { expect, test, type Page } from '@playwright/test'
import { payableRows } from '../shared/payables'
import { button } from './batch-fixture'
import { askOwner } from './company-fixture'
import { field } from './employee-fixture'
import { date, payableOwner, supplier } from './payableFixture'
import { suggestedCodes } from '../shared/payableJournal'
import { confirm, fits, main, practice, review, type Setup } from './payables-ui'
import { openWorkspace } from './workspace'

async function configure(page: Page, team: Setup) {
  await openWorkspace(page, 'Books')
  await button(page, 'Payables').click()
  await button(page, 'Set up payable accounts').press('Enter')
  await review(page)
  await expect(main(page).getByText('New account')).toHaveCount(11)
  await button(page, 'Cancel').click()
  expect((await team.read()).entries).toHaveLength(0)
  await askOwner(page, 'Set up payable accounts')
  await review(page)
  await fits(page)
  await confirm(page)
  await button(page, 'Unbilled').click()
  await button(page, 'Accrue delivery').click()
  await field(page, 'Provisional value (₹)').fill('950')
  await review(page)
  await expect(main(page)).toContainText('Debit ₹950.00')
  await confirm(page)
  await team.invoice()
  await button(page, 'Refresh payables').click()
  await button(page, 'Overview').click()
  await expect(main(page)).toContainText('Unposted tax')
  await expect(main(page)).toContainText('₹180.00')
}

async function purchase(page: Page, team: Setup) {
  await askOwner(page, 'Post supplier invoice PAY-001')
  await expect(field(page, 'Supplier invoice')).toHaveValue(team.billId)
  await expect(field(page, 'Payment due')).toHaveValue('2027-01-19')
  await field(page, 'Cost destination').selectOption('inventory')
  await field(page, 'Saved purchase check').selectOption(team.checkId)
  await field(page, 'Evidence reference').fill('Source document PAY-001')
  await review(page)
  await expect(main(page)).toContainText('Debit ₹50.00')
  await expect(main(page)).toContainText('Credit ₹1,180.00')
  await button(page, 'Edit draft').click()
  await expect(field(page, 'Evidence reference')).toHaveValue('Source document PAY-001')
  await review(page)
  await fits(page)
  await confirm(page)
  await askOwner(page, 'How much do we owe this supplier and how much tax is pending?')
  await expect(field(page, 'Supplier filter')).toHaveValue(supplier)
  await expect(main(page)).toContainText('₹180.00')
}

async function reviewCredit(page: Page, team: Setup, delayed = false) {
  await askOwner(page, 'Review ITC for invoice PAY-001 line 1')
  if (delayed) await field(page, 'Saved purchase check').selectOption(team.checkId)
  await field(page, 'Intended use').selectOption('shared')
  await field(page, 'Recoverable amount (₹)').fill('108')
  await field(page, 'GSTR-2B').selectOption('matched')
  await field(page, 'IMS').selectOption('accepted')
  await field(page, 'Responsible reviewer').fill('Example reviewer')
  await field(page, 'Review due').fill('2027-01-19')
  await field(page, 'Cost destination').selectOption('inventory')
  await field(page, 'Evidence reference').fill('Practice statement')
  await review(page)
  await expect(main(page)).toContainText('Debit ₹72.00')
  if (delayed) await expect(main(page)).toContainText('#2 · PAY-001')
  await confirm(page)
  await fits(page)
  expect(payableRows(await team.read())[0]).toMatchObject({ due: 118000, cost: 107200 })
}

async function movement(page: Page, action: string) {
  await button(page, action).click()
  await field(page, 'Amount (₹)').fill('35')
  await field(page, 'Cost destination').selectOption('inventory')
  await field(page, 'Evidence reference').fill('Statement ' + action)
  await review(page)
  await confirm(page)
}

test('AP-01,02,03,08,09,10 map, accrue, recognize and reconcile a purchase on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 820 })
  await practice(page, async team => {
    await configure(page, team)
    await purchase(page, team)
    await reviewCredit(page, team)
    for (const action of ['Claim ITC', 'Reverse ITC', 'Reclaim ITC']) await movement(page, action)
    expect(payableRows(await team.read())[0].taxes[0].credit).toMatchObject({ eligible: 7300, claimed: 3500, blocked: 7200 })
    await askOwner(page, 'Show payables history')
    await page.getByText(/#7 · Reclaim ITC/).click()
    await expect(main(page)).toContainText('Statement Reclaim ITC')
    await fits(page)
    await button(page, 'Books').click()
    await button(page, 'Entries').click()
    await expect(main(page)).toContainText('Linked to Payables')
  }, false)
})

test('AP-08 · a later assessment supplies a missing component split and remains visible in history', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 780 })
  await practice(page, async team => {
    await team.save({ action: 'setup', mapping: suggestedCodes, date, reason: 'Mapping checked' })
    await team.store.materialBills.receive({
      operationId: team.billId, supplier, invoiceNumber: 'PAY-001', invoiceDate: date,
      lines: [{ code: 'ING-0001', quantity: 10000, amount: 100000, tax: 18000, lot: 'Other' }],
    }, payableOwner.username)
    await team.save({ ...team.post, checkId: undefined })
    await reviewCredit(page, team, true)
    await button(page, 'History').click()
    await page.getByText(/#3 · Review ITC/).click()
    await expect(main(page)).toContainText('#2 · PAY-001')
    expect((await team.read()).entries.at(-1)?.change).toMatchObject({ checkId: team.checkId })
  }, false)
})
