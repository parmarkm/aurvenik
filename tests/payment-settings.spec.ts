import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import { button } from './batch-fixture'
import { choice, fits, main, practice } from './billing-ui'
import { walkIn } from './billingFixture'
import { askOwner } from './company-fixture'
import { field, switchToBarista } from './employee-fixture'
import { openWorkspace } from './workspace'

async function reviewSettings(page: Page) {
  await button(page, 'Review payment settings').click()
  await fits(page)
}

async function saveSettings(page: Page) {
  await reviewSettings(page)
  await button(page, 'Confirm payment settings').click()
  await expect(main(page)).toContainText('Payment settings saved.')
}

async function recoverSettings(page: Page) {
  const submitted: string[] = []
  await page.route('**/api/settings/payments', async route => {
    if (route.request().method() !== 'PUT') return route.continue()
    submitted.push(route.request().postDataJSON().id)
    if (submitted.length > 1) return route.continue()
    expect((await route.fetch()).ok()).toBe(true)
    await route.abort('connectionreset')
  })
  await reviewSettings(page)
  await button(page, 'Confirm payment settings').click()
  await expect(button(page, 'Retry settings confirmation')).toBeEnabled()
  await page.reload()
  await openWorkspace(page, 'Settings')
  await button(page, 'Payments').click()
  await button(page, 'Retry settings confirmation').click()
  await expect(main(page)).toContainText('Payment settings saved.')
  expect(submitted).toEqual([submitted[0], submitted[0]])
  await page.unroute('**/api/settings/payments')
}

async function switchAndCharge(page: Page, password: string) {
  await switchToBarista(page, password)
  await button(page, 'Workspaces').click()
  await expect(button(page, 'Settings')).toHaveCount(0)
  await button(page, 'Close workspaces').click()
  await button(page, 'Add Cappuccino').click()
  await button(page, 'Takeaway').click()
  await askOwner(page, 'Review card checkout')
  await button(page, 'Charge').click()
  const mode = choice(page, 'Payment method')
  await expect(mode).toHaveValue('upi')
  await expect(mode.locator('option')).toHaveText(['Cash', 'UPI', 'Split'])
  await expect(page.getByRole('dialog')).toContainText('Requested payment method unavailable')
  await button(page, 'Review payment').click()
  await button(page, 'Confirm payment received').click()
  await expect(page.getByRole('dialog', { name: 'Payment complete' })).toContainText('UPI')
}

test('PAY-05A–C/E · Owner configures checkout and simulates a gateway, then cashier uses the permitted mode', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 840 })
  await practice(page, async team => {
    await openWorkspace(page, 'Settings')
    await button(page, 'Payments').click()
    const takeout = page.getByRole('group', { name: 'Takeaway', exact: true })
    await takeout.getByRole('checkbox', { name: 'Card', exact: true }).uncheck()
    await choice(page, 'Default for Takeaway').selectOption('upi')
    await choice(page, 'Gateway for testing').selectOption('simulated')
    await recoverSettings(page)
    await askOwner(page, 'Test simulated payment gateway')
    await choice(page, 'Test outcome').selectOption('failed')
    await button(page, 'Run gateway test').click()
    await expect(main(page)).toContainText('pending → failed')
    expect(await team.store.today()).toMatchObject({ count: 0 })
    await page.setViewportSize({ width: 1200, height: 820 })
    await switchAndCharge(page, team.barista)
    expect((await team.store.closing.view(false)).preview.tenders).toMatchObject({ cash: 0, upi: 12000 })
  })
})

async function receiveDD(page: Page, number: string, invoice: string) {
  await askOwner(page, 'Record demand draft for invoice ' + number)
  await expect(choice(page, 'Invoice')).toHaveValue(invoice)
  await field(page, 'Issuing bank').fill('Practice Bank')
  await field(page, 'Demand draft reference').fill('DD-211')
  await field(page, 'Draft amount (₹)').fill('80')
  await button(page, 'Review demand draft').click()
  await expect(page.getByRole('dialog')).toContainText('₹80.00 pending clearance')
  await button(page, 'Confirm draft received').click()
  await expect(main(page)).toContainText('Demand draft recorded and pending clearance.')
}

async function clearDD(page: Page) {
  await askOwner(page, 'Review demand draft clearance')
  await button(page, 'Clear draft').click()
  await choice(page, 'Deposited bank account').selectOption('BANK.CUR')
  await button(page, 'Review clearance').click()
  await expect(page.getByRole('dialog')).toContainText('Bank-confirmed deposit to BANK.CUR')
  await button(page, 'Confirm bank clearance').click()
  await expect(main(page)).toContainText('Demand draft cleared.')
}

test('PAY-05D/E · enable demand drafts by prompt, then receive and clear one against an invoice in Books', async ({ page }) => {
  await practice(page, async team => {
    const { store, company, cafe } = team
    await askOwner(page, 'Enable demand drafts')
    await expect(field(page, 'Enable demand draft for credit invoices')).toBeChecked()
    await saveSettings(page)
    const { revision } = await store.books.books()
    await store.books.saveBook({ id: randomUUID(), companyId: company.id, revision, change: {
      kind: 'account', code: 'BANK.CUR', name: 'Practice bank', category: 'asset',
    } }, team.owner.username)
    const invoice = await team.save({ kind: 'issue', order: {
      ...walkIn(cafe.id), settlement: 'credit', consent: 'DPDP-1',
      buyer: { name: 'Practice Buyer', state: '27', address: 'Example Road', pin: '411001' },
    } })
    await receiveDD(page, invoice.document!.number, invoice.id)
    await clearDD(page)
    expect((await team.read()).rows.find(row => row.id === invoice.id)?.outstanding).toBe(4000)
    await openWorkspace(page, 'Night close')
    await expect(page.getByLabel('Collections by payment method')).toContainText('Expected cash₹0')
  })
})
