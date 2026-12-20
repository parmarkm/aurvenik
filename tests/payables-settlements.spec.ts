import { expect, test, type Page } from '@playwright/test'
import { advances, payableRows } from '../shared/payables'
import { button } from './batch-fixture'
import { askOwner } from './company-fixture'
import { field, switchToBarista } from './employee-fixture'
import { confirm, endpoint, main, practice, review, type Setup } from './payables-ui'

async function advance(page: Page, team: Setup) {
  await askOwner(page, 'Record supplier advance for Mill Sample amount ₹100')
  await expect(field(page, 'Amount (₹)')).toHaveValue('100.00')
  await field(page, 'Reference').fill('AP-ADV')
  await review(page)
  await confirm(page)
  const [row] = advances(await team.read())
  expect(row.remaining).toBe(10000)
  await button(page, 'Use AP-ADV').click()
  await field(page, 'Supplier invoice').selectOption(team.billId)
  await expect(field(page, 'Available advance')).toHaveValue(row.advanceId)
  await button(page, 'Cancel').click()
  await askOwner(page, 'Apply supplier advance to invoice PAY-001')
  await field(page, 'Available advance').selectOption(row.advanceId)
  await field(page, 'Amount (₹)').fill('100')
  await field(page, 'Reference').fill('AP-APPLICATION')
  await review(page)
  await expect(main(page)).toContainText('No new bank payment')
  await confirm(page)
  expect(advances(await team.read())[0].remaining).toBe(0)
}

async function payment(page: Page) {
  await askOwner(page, 'Record payment for invoice PAY-001 amount ₹200 on 2026-12-20')
  await expect(field(page, 'Posting date')).toHaveValue('2026-12-20')
  await field(page, 'Reference').fill('AP-PAYMENT')
  await review(page)
  await expect(main(page)).toContainText('Credit ₹200.00')
  await confirm(page)
}

async function note(page: Page, type: string, value: string) {
  await button(page, type + ' note').click()
  await field(page, 'Reference').fill('AP-' + type)
  await field(page, 'Amount (₹)').fill(value)
  await field(page, 'Cost destination').selectOption('inventory')
  await review(page)
  await confirm(page)
}

async function lostReply(page: Page) {
  const attempts: string[] = []
  await page.route('**' + endpoint, async route => {
    if (route.request().method() !== 'PUT') return route.continue()
    attempts.push(route.request().postData()!)
    if (attempts.length > 1) return route.continue()
    expect((await route.fetch()).ok()).toBe(true)
    await route.abort('connectionreset')
  })
  await button(page, 'Confirm changes').click()
  await button(page, 'Retry save').click()
  await expect(button(page, 'Refresh payables')).toBeVisible()
  await page.unroute('**' + endpoint)
  expect(attempts).toEqual([attempts[0], attempts[0]])
}

test('AP-04–07 supplier cash, price notes and allocated return with interrupted approval', async ({ page }) => {
  await practice(page, async team => {
    await team.save(team.post)
    await advance(page, team)
    await payment(page)
    await note(page, 'Credit', '20')
    await note(page, 'Debit', '10')
    expect(payableRows(await team.read())[0]).toMatchObject({ paid: 30000, due: 87000 })
    await askOwner(page, 'Return goods for invoice PAY-001 line 1')
    await field(page, 'Credit reference').fill('AP-RETURN')
    await field(page, 'Quantity to return').fill('1 kg')
    await field(page, 'Cost destination').selectOption('inventory')
    await review(page)
    await expect(main(page)).toContainText('Supplier credit ₹118.00')
    await lostReply(page)
    const book = await team.read()
    expect(payableRows(book)[0]).toMatchObject({ due: 75200, cost: 89000 })
    expect(book.settlements.filter(row => row.action === 'return')).toHaveLength(1)
    expect(payableRows(book)[0].taxes[0].credit.pending).toBe(16200)
  })
})

test('AP-11 stale review and account switch never transfer supplier authority', async ({ page }) => {
  await practice(page, async team => {
    await team.save(team.post)
    await askOwner(page, 'Record payment for invoice PAY-001 amount ₹200')
    await field(page, 'Reference').fill('AP-MANUAL')
    await review(page)
    await team.save({ action: 'payment', billId: team.billId, date: team.post.date, reference: 'AP-OTHER',
      amount: 300, reason: 'Practice' })
    await button(page, 'Confirm changes').click()
    await button(page, 'Reload payables').click()
    await expect(main(page)).toContainText('₹1,177.00')
    await button(page, 'Record payment').click()
    await button(page, 'Switch account').click()
    await expect(page.getByRole('dialog')).toContainText('Save or discard your Books changes')
    await button(page, 'Go back').click()
    await switchToBarista(page, team.password)
    await expect(main(page)).not.toContainText('PAY-001')
    expect((await page.request.get(new URL(endpoint, page.url()).href)).status()).toBe(403)
    expect((await team.read()).settlements).toHaveLength(1)
  })
})
