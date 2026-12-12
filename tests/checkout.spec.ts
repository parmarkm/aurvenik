import { expect, test, type Page } from '@playwright/test'

function button(page: Page, name: string) {
  return page.getByRole('button', { name, exact: true })
}

async function addOrder(page: Page) {
  await button(page, 'Add Cappuccino').click()
  await button(page, 'Add Sourdough Loaf').click()
}

async function payCash(page: Page) {
  await page.getByRole('button', { name: /^Charge/ }).click()
  await button(page, 'Confirm cash').click()
}

async function checkReceiptAndSales(page: Page, total: string) {
  const receipt = page.getByRole('dialog')
  await expect(receipt).toContainText('Payment complete')
  await expect(receipt).toContainText('₹180')
  await button(page, 'New order').click()
  await page.reload()
  await button(page, 'Sales').click()
  await expect(page.getByRole('heading', { name: 'Today’s sales' })).toBeVisible()
  await expect(page.getByTestId('daily-total')).toHaveText(total)
}

test('a checkout retry preserves one sale, and a new identical order counts twice', async ({ page }) => {
  await page.goto('/')
  await page.route('**/api/checkout', async route => {
    expect(route.request().method()).toBe('POST')
    const response = await route.fetch()
    expect(response.ok()).toBe(true)
    await route.abort()
  }, { times: 1 })

  await button(page, 'Add Cappuccino').click()
  await addOrder(page)
  await button(page, 'Decrease Cappuccino').click()
  await payCash(page)
  await expect(button(page, 'Retry checkout')).toBeVisible()
  await page.reload()
  await button(page, 'Retry checkout').click()
  await checkReceiptAndSales(page, '₹180')

  await button(page, 'Point of sale').click()
  await addOrder(page)
  await payCash(page)
  await checkReceiptAndSales(page, '₹360')
})

test('mobile search, order correction and cancellation work without a model', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 })
  await page.goto('/')
  await button(page, 'Bakery').click()
  await expect(button(page, 'Add Cappuccino')).toHaveCount(0)
  await page.getByRole('textbox', { name: 'Search menu' }).fill('bread')
  await button(page, 'Add Sourdough Loaf').click()
  await page.getByRole('button', { name: /View order/ }).click()
  await button(page, 'Takeaway').click()
  await button(page, 'Increase Sourdough Loaf').click()
  await button(page, 'Charge').click()
  await expect(page.getByRole('dialog')).toContainText('₹120')
  await button(page, 'Cancel').click()
  await button(page, 'Remove Sourdough Loaf').click()
  await expect(button(page, 'Charge')).toBeDisabled()
  await button(page, 'Ask AI').click()
  await expect(page.getByRole('dialog')).toContainText('isn’t configured')
  await button(page, 'View today’s sales directly').click()
  await expect(page.getByRole('status')).toContainText('₹')
})
