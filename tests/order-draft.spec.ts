import { expect, test, type Page } from '@playwright/test'
import { defaultSettings } from '../shared/settings'

const endpoint = '**/api/assistant/order'
const prompt = 'Two cappuccinos and one sourdough loaf, takeaway.'
const takeaway = (quantity: number) => ({
  service: 'Takeaway',
  items: [{ productId: 'coffee', quantity }, { productId: 'bread', quantity: 1 }],
})

function button(page: Page, name: string) {
  return page.getByRole('button', { name, exact: true })
}

function cart(page: Page) {
  return page.getByRole('complementary', { name: 'Current order' })
}

async function review(page: Page, text: string) {
  await page.getByRole('textbox', { name: 'Order instructions' }).fill(text)
  await button(page, 'Review order').click()
}

async function verifyCorrection(page: Page) {
  await expect(button(page, 'Takeaway')).toHaveAttribute('aria-pressed', 'true')
  await expect(cart(page)).toContainText('₹180')
  await button(page, 'Charge').click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('1 × Cappuccino')
  await expect(dialog).toContainText('1 × Sourdough Loaf')
  await expect(dialog).toContainText('₹180')
  await expect(button(page, 'Confirm cash')).toBeEnabled()
}

test.beforeEach(async ({ page }) => {
  const ai = { ...defaultSettings.ai, enabled: true, model: 'default', catalog: 'info' }
  await page.route('**/api/settings', route => route.fulfill({ json: { ...defaultSettings, ai } }))
  await page.route('**/api/status', route => route.fulfill({ json: { assistant: true } }))
  await page.route('**/api/checkout', () => { throw new Error('An unpaid draft must never record cash.') })
  await page.goto('/')
})

test('reviewing and cancelling a typed order leaves the basket untouched', async ({ page }) => {
  await page.route(endpoint, route => {
    expect(route.request().postDataJSON()).toEqual({ revision: 0, prompt, basket: { service: 'Dine in', items: [] } })
    return route.fulfill({ json: takeaway(2) })
  })
  await button(page, 'Order with AI').click()
  await review(page, prompt)
  await expect(button(page, 'Apply to order')).toBeVisible()
  await expect(page.getByText('₹300', { exact: true })).toBeVisible()
  await expect(button(page, 'Charge')).toBeDisabled()
  await button(page, 'Cancel').click()
  await expect(button(page, 'Apply to order')).toHaveCount(0)
  await expect(button(page, 'Dine in')).toHaveAttribute('aria-pressed', 'true')
  await expect(button(page, 'Charge')).toBeDisabled()
})

test('on mobile a cashier can approve a draft once and correct it by tapping', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 })
  await page.route(endpoint, route => route.fulfill({ json: takeaway(2) }))
  await button(page, 'Order with AI').click()
  await review(page, prompt)
  await button(page, 'Apply to order').click()
  await expect(button(page, 'Apply to order')).toHaveCount(0)
  await expect(page.getByLabel('Order instructions')).toHaveValue('')
  await page.getByRole('button', { name: /View order/ }).click()
  await expect(cart(page)).toContainText('₹300')
  await button(page, 'Decrease Cappuccino').click()
  await verifyCorrection(page)
})

test('a typed correction uses the existing manually entered basket', async ({ page }) => {
  const correction = 'Make that one cappuccino.'
  await page.route(endpoint, route => {
    expect(route.request().postDataJSON()).toEqual({ revision: 0, prompt: correction, basket: takeaway(2) })
    return route.fulfill({ json: takeaway(1) })
  })
  await button(page, 'Takeaway').click()
  await button(page, 'Add Cappuccino').click()
  await button(page, 'Add Cappuccino').click()
  await button(page, 'Add Sourdough Loaf').click()
  await button(page, 'Order with AI').click()
  await review(page, correction)
  await expect(button(page, 'Apply to order')).toBeVisible()
  await expect(cart(page)).toContainText('₹300')
  await button(page, 'Apply to order').click()
  await verifyCorrection(page)
})

test('editing the order invalidates a reviewed draft', async ({ page }) => {
  await page.route(endpoint, route => route.fulfill({ json: takeaway(2) }))
  await button(page, 'Order with AI').click()
  await review(page, prompt)
  await expect(button(page, 'Apply to order')).toBeVisible()
  await button(page, 'Add Sourdough Loaf').click()
  await expect(page.getByText(/changed/i)).toBeVisible()
  await expect(button(page, 'Apply to order')).toHaveCount(0)
  await expect(cart(page)).toContainText('₹60')
})

test('a slow AI reply cannot replace an order edited while waiting', async ({ page }) => {
  let release = () => {}
  const pending = new Promise<void>(resolve => { release = resolve })
  await page.route(endpoint, async route => {
    await pending
    await route.fulfill({ json: takeaway(2) })
  })
  await button(page, 'Order with AI').click()
  const sent = page.waitForRequest(endpoint)
  await review(page, prompt)
  await sent
  await button(page, 'Takeaway').click()
  release()
  await expect(page.getByText(/changed/i)).toBeVisible()
  await expect(button(page, 'Apply to order')).toHaveCount(0)
  await expect(button(page, 'Charge')).toBeDisabled()
})

for (const [status, message] of [[422, 'Which cake?'], [503, 'The model timed out.']] as const) {
  test('the cashier can continue manually after ' + status, async ({ page }) => {
    await page.route(endpoint, route => route.fulfill({ status, json: { message } }))
    await button(page, 'Add Cappuccino').click()
    await button(page, 'Order with AI').click()
    await review(page, 'One cake')
    await expect(page.getByText(message)).toBeVisible()
    await expect(button(page, 'Apply to order')).toHaveCount(0)
    await expect(cart(page)).toContainText('₹120')
    await expect(button(page, 'Add Pineapple Cake')).toBeDisabled()
    await button(page, 'Add Iced Latte').click()
    await button(page, 'Charge').click()
    await expect(page.getByRole('dialog')).toContainText('₹270')
  })
}

test('a reviewed AI suggestion cannot reserve an item before its first receipt', async ({ page }) => {
  await expect(button(page, 'Add Pineapple Cake')).toBeDisabled()
  await page.route(endpoint, route => route.fulfill({
    json: { service: 'Dine in', items: [{ productId: 'pineapple', quantity: 1 }] },
  }))
  await button(page, 'Order with AI').click()
  await review(page, 'One Pineapple Cake')
  await button(page, 'Apply to order').click()
  await expect(page.getByRole('alert')).toContainText('fewer unreserved units')
  await expect(cart(page)).not.toContainText('Pineapple Cake')
  await expect(button(page, 'Charge')).toBeDisabled()
})
