import { stockLatte } from './cleared-sale'
import { expect, test, type Page } from '@playwright/test'
import { button } from './batch-fixture'
import { buyer, choice, compare, confirm, main, practice, review } from './billing-ui'
import { askOwner } from './company-fixture'
import { field } from './employee-fixture'
import { openWorkspace } from './workspace'

async function setup(page: Page) {
  await askOwner(page, 'Configure billing terms')
  await field(page, 'Balance due in days').fill('10')
  await choice(page, 'Advance due').selectOption('before-pickup')
  await review(page)
  await expect(main(page)).toContainText('Add account')
  await expect(main(page)).toContainText('10 days after issue')
  await confirm(page, 1)
}

async function cashReceipt(page: Page) {
  await button(page, 'Add Cappuccino').click()
  await button(page, 'Charge').click()
  await button(page, 'Confirm cash').click()
  await expect(page.getByRole('dialog')).toContainText('₹120')
  await button(page, 'New order').click()
  await openWorkspace(page, 'Books')
  await button(page, 'Billing').click()
  await button(page, 'Bill a receipt').click()
  await expect(button(page, 'Review receipt #1')).toBeVisible()
  await field(page, 'Receipt number').fill('1')
  await button(page, 'Load receipt').click()
  await expect(choice(page, 'Product 1')).toHaveValue('coffee')
  await expect(field(page, 'Quantity 1')).toHaveAttribute('readonly', '')
  await choice(page, 'Supply 1').selectOption('restaurant')
  await review(page)
  await compare(page, [
    'Tax invoice', 'Walk-in customer', 'Receipt #1', 'SAC 996331', 'GST 5.00%', 'CGST ₹2.86', 'SGST ₹2.85',
    'Base ₹114.29', '₹120.00', 'Paid in cash',
  ])
  await confirm(page, 2)
}

async function credit(page: Page) {
  await askOwner(page, 'Prepare credit note for billing document 2 line 1 amount ₹10')
  await expect(field(page, 'Adjustment before tax (₹)')).toHaveValue('10.00')
  await field(page, 'Reason').fill('Practice price correction')
  await review(page)
  await compare(page, [
    'Credit note', 'CN/2026/000001', 'Original TI/2026/000001', 'Line 1', 'Practice price correction',
    'CGST ₹0.25', 'SGST ₹0.25', 'Refund due', '₹10.50',
  ])
  await confirm(page, 3)
  await button(page, 'Receivables').click()
  await expect(main(page)).toContainText('Refund owed ₹10.50')
}

test('SAL-03,04,09 · billing a local cash receipt and issuing a note preserve the original payment', async ({ page }) => {
  await practice(page, async ({ store, read }) => {
    await cashReceipt(page)
    await button(page, 'Bill a receipt').click()
    await expect(main(page)).toContainText('No unbilled receipts today.')
    await expect(button(page, 'Review receipt #1')).toHaveCount(0)
    await button(page, 'Cancel').click()
    await credit(page)
    expect(await store.today()).toMatchObject({ total: 12000, count: 1 })
    expect((await read()).rows).toContainEqual(expect.objectContaining({ receipt: 1, amount: 12000 }))
  })
})

async function preorder(page: Page, revision: number) {
  await askOwner(page, 'Prepare a pre-order for 2 Sourdough Loaf')
  await expect(choice(page, 'Product 1')).toHaveValue('bread')
  await expect(field(page, 'Quantity 1')).toHaveValue('2')
  await field(page, 'Ready at (IST)').fill('2026-12-22T16:00')
  await buyer(page)
  await review(page)
  await expect(main(page)).toContainText('Advance before pickup')
  await confirm(page, revision)
}

test('SAL-01,07,08 · book, cancel and fulfil pre-orders with explicit terms and a single sale', async ({ page }) => {
  await practice(page, async ({ store, read }) => {
    await setup(page)
    await preorder(page, 2)
    await button(page, 'Cancel pre-order').click()
    await field(page, 'Reason').fill('Change pickup')
    await review(page)
    await confirm(page, 3)
    await preorder(page, 4)
    expect((await store.today()).count).toBe(0)
    await askOwner(page, 'Fulfil pre-order 4')
    await review(page)
    await compare(page, ['Example Buyer', 'TI/2026/000001', 'Sourdough Loaf', '₹120.00'])
    await confirm(page, 5)
    expect(await store.today()).toMatchObject({ total: 12000, count: 1 })
    expect((await read()).rows.filter(row => row.open)).toHaveLength(0)
  }, false)
})

test('SAL-05 · manually issue and review an exempt bill of supply', async ({ page }) => {
  await practice(page, async ({ store }) => {
    await stockLatte(store)
    await openWorkspace(page, 'Books')
    await button(page, 'Billing').click()
    await button(page, 'New sale').click()
    await choice(page, 'Product 1').selectOption('latte')
    await choice(page, 'Supply 1').selectOption('restaurant')
    await review(page)
    await compare(page, ['Exempt', 'Bill of supply', 'BS/2026/000001', '₹150.00'])
    await confirm(page, 2)
    await button(page, 'View document B2').click()
    const paper = page.locator('[data-print-invoice]')
    await expect(paper).toContainText('Bill of supply')
    await expect(paper).not.toContainText(/CGST|SGST|IGST/)
    await button(page, 'Done').click()
  })
})
