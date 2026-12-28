import { expect, test, type Page } from '@playwright/test'
import { button } from './batch-fixture'
import { choice, confirm, fits, main, practice, review } from './billing-ui'
import { askOwner } from './company-fixture'
import { field, switchToBarista } from './employee-fixture'
import { openWorkspace } from './workspace'

async function setup(page: Page) {
  await askOwner(page, 'Configure billing terms')
  await field(page, 'UPI clearing').fill('AR.UPI')
  await field(page, 'Card clearing').fill('AR.CARD')
  await review(page)
  await expect(main(page)).toContainText('AR.UPI')
  await expect(main(page)).toContainText('AR.CARD')
  await confirm(page, 2)
  await askOwner(page, 'Configure POS billing')
  await field(page, 'Supplier address').fill('12 Practice Road')
  await button(page, 'Select single matches').click()
  await button(page, 'Review formats').click()
  await button(page, 'Approve POS billing').click()
  await expect(main(page)).toContainText('Active · v1')
}

async function splitReview(page: Page) {
  await button(page, 'Add Cappuccino').click()
  await button(page, 'Add Cappuccino').click()
  await button(page, 'Add Sourdough Loaf').click()
  await askOwner(page, 'Review split checkout with ₹100 cash and ₹200 UPI')
  await button(page, 'Charge').click()
  await expect(choice(page, 'Payment method')).toHaveValue('split')
  await expect(field(page, 'Cash amount (₹)')).toHaveValue('100.00')
  await expect(field(page, 'UPI amount (₹)')).toHaveValue('200.00')
  await field(page, 'UPI amount (₹)').fill('199.99')
  await button(page, 'Review payment').click()
  await expect(page.getByRole('alert')).toContainText('add up')
  await expect(button(page, 'Confirm payment received')).toHaveCount(0)
  await field(page, 'UPI amount (₹)').fill('200')
  await button(page, 'Review payment').press('Enter')
  await expect(button(page, 'Confirm payment received')).toBeEnabled()
  await fits(page)
}

async function recover(page: Page) {
  const payloads: unknown[] = []
  const endpoint = '**/api/checkout'
  await page.route(endpoint, async route => {
    payloads.push(route.request().postDataJSON())
    if (payloads.length > 1) return route.continue()
    expect((await route.fetch()).ok()).toBe(true)
    await route.abort('connectionreset')
  })
  await button(page, 'Confirm payment received').click()
  await expect(button(page, 'Retry checkout')).toBeVisible()
  await page.reload()
  await button(page, 'Retry checkout').click()
  await expect(page.getByRole('dialog')).toContainText('TI/2026/000001')
  expect(payloads[0]).toMatchObject({ tender: { cash: 10000, upi: 20000, card: 0 } })
  expect(payloads).toEqual([payloads[0], payloads[0]])
  await page.unroute(endpoint)
}

async function printLayouts(page: Page) {
  const paper = page.getByRole('dialog')
  await expect(paper.getByLabel('Payment amounts').locator('dd')).toHaveText(['₹100.00', '₹200.00'])
  await button(page, 'View invoice').click()
  await expect(paper.getByLabel('Payment amounts').locator('dd')).toHaveText(['₹100.00', '₹200.00'])
}

test('PAY-02A–E · staff review a prompted split, recover the original invoice and reconcile the drawer', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 790 })
  await practice(page, async ({ store, barista }) => {
    await setup(page)
    await switchToBarista(page, barista)
    await splitReview(page)
    expect(await store.today()).toMatchObject({ count: 0 })
    await recover(page)
    await printLayouts(page)
    expect(await store.today()).toMatchObject({ count: 1, total: 30000 })
    await button(page, 'New order').click()
    await openWorkspace(page, 'Night close')
    await expect(page.getByLabel('Collections by payment method').locator('dd')).toHaveText(['₹100', '₹200', '₹0', '₹300'])
    await openWorkspace(page, 'Sales')
    await page.getByRole('button', { name: /#0001/ }).click()
    await printLayouts(page)
  })
})

async function cancelUPI(page: Page) {
  await button(page, 'Add Cappuccino').click()
  await askOwner(page, 'Review UPI checkout')
  await button(page, 'Charge').click()
  await expect(choice(page, 'Payment method')).toHaveValue('upi')
  await button(page, 'Review payment').click()
  await expect(button(page, 'Confirm payment received')).toBeEnabled()
  await button(page, 'Cancel').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
}

async function upi(page: Page) {
  await askOwner(page, 'Review UPI checkout')
  await button(page, 'Charge').click()
  await button(page, 'Review payment').click()
  await button(page, 'Confirm payment received').click()
  await expect(page.getByRole('dialog')).toContainText('Paid by UPI')
  await button(page, 'New order').click()
}

async function card(page: Page) {
  await button(page, 'Add Cappuccino').click()
  await button(page, 'Charge').click()
  await choice(page, 'Payment method').selectOption('card')
  await button(page, 'Review payment').click()
  await expect(button(page, 'Confirm payment received')).toBeEnabled()
  await button(page, 'Confirm payment received').press('Enter')
  await expect(page.getByRole('dialog')).toContainText('Paid by card')
  await expect(page.getByLabel('Payment amounts').locator('dd')).toHaveText(['₹120.00'])
}

test('PAY-02A/E · cancel a UPI review and confirm a card payment manually with the model off', async ({ page }) => {
  await practice(page, async ({ store }) => {
    expect((await store.settings.read()).ai?.enabled ?? false).toBe(false)
    await cancelUPI(page)
    expect(await store.today()).toMatchObject({ count: 0 })
    await upi(page)
    await card(page)
    expect((await store.today()).sales.map(sale => sale.tender)).toMatchObject([
      { card: 12000, cash: 0 }, { upi: 12000, cash: 0 },
    ])
  })
})
