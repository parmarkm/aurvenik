import { expect, test, type Page } from '@playwright/test'
import { practiceEntitlements, practiceMembers } from '../server/practiceMembers'
import { button } from './batch-fixture'
import { choice, compare, fits, practice } from './billing-ui'
import { field } from './employee-fixture'
import { confirm, endpoint, find, member, modal, noTrace, observe, prompt, view } from './member-ui'
import { ask } from './practice-day/setup'

async function scanFirst(page: Page) {
  await expect(button(page, 'Non-member')).toHaveAttribute('aria-pressed', 'true')
  await member(page).press('Enter')
  await find(page, 'Scan QR')
  await view(page)
  await button(page, 'Verify member').press('Enter')
  await compare(page, ['Simran', 'Oat milk', 'NUARK-•••92P', '17.5%', 'Add items'], modal(page))
  await page.screenshot({ path: test.info().outputPath('profile-before-items.png'), animations: 'disabled' })
  await button(page, 'Back to basket').press('Enter')
  await expect(button(page, 'Member verified')).toBeVisible()
  await expect(page.getByText('Oat milk')).toHaveCount(0)
}

async function split(page: Page) {
  await ask(page, 'Review split payment for this bill.')
  await expect(modal(page)).toContainText('₹153.00')
  await button(page, 'Charge').click()
  await expect(choice(page, 'Payment method')).toHaveValue('split')
  await field(page, 'Cash amount (₹)').fill('100')
  await field(page, 'UPI amount (₹)').fill('80')
  await button(page, 'Review payment').click()
  await expect(modal(page).getByRole('alert')).toContainText('add up')
  await field(page, 'UPI amount (₹)').fill('53')
  await button(page, 'Review payment').click()
  await expect(button(page, 'Confirm payment received')).toBeEnabled()
}

async function recover(page: Page) {
  const requests: unknown[] = []
  let release!: () => void
  const delay = new Promise<void>(resolve => { release = resolve })
  await page.route('**/api/checkout', async route => {
    requests.push(route.request().postDataJSON())
    if (requests.length > 1) {
      await delay
      return route.continue()
    }
    expect((await route.fetch()).ok()).toBe(true)
    await route.abort('connectionreset')
  })
  await button(page, 'Confirm payment received').click()
  await expect(button(page, 'Retry checkout')).toBeVisible()
  await noTrace(page)
  await page.reload()
  await button(page, 'Retry checkout').click()
  try {
    await expect(modal(page).getByRole('status')).toContainText('Waiting for the receipt')
    await expect(modal(page)).not.toContainText(/₹|Payment method|Confirm cash/)
  } finally { release() }
  await compare(page, ['Payment complete', '₹153.00', 'NUARK-•••92P'], modal(page))
  expect(requests[0]).toMatchObject({
    member: { reviewRef: expect.any(String), quoteRef: expect.any(String) },
    tender: { cash: 10000, upi: 5300 },
  })
  expect(requests).toEqual([requests[0], requests[0]])
}

test('OB-03D-02/03/04 · scan before adding items, reprice a saved cart, split and recover once', async ({ page }) => {
  await practice(page, async ({ store }) => {
    const calls = observe(page)
    await scanFirst(page)
    await button(page, 'Add Cappuccino').click()
    await expect(page.locator('.cart-total strong')).toHaveText('₹99')
    await button(page, 'Add Sourdough Loaf').click()
    await expect(page.locator('.cart-total strong')).toHaveText('₹153')
    await expect(button(page, 'Charge')).toBeEnabled()
    await page.screenshot({ path: test.info().outputPath('member-cart.png'), animations: 'disabled' })
    await split(page)
    await recover(page)
    expect(await store.today()).toMatchObject({ count: 1, total: 15300 })
    expect(calls.join(' ')).not.toMatch(/Simran|Oat milk|A7K92P|P4M8CX|555.?0103|\/api\/assistant\/order/)
    await button(page, 'New order').click()
    await expect(button(page, 'Non-member')).toHaveAttribute('aria-pressed', 'true')
  }, true, false, undefined, practiceMembers, practiceEntitlements)
})

test('OB-03D-03 · reloading a reserved cart requires a fresh check or an explicit walk-in decision', async ({ page }) => {
  await practice(page, async ({ store }) => {
    await scanFirst(page)
    await button(page, 'Add Cappuccino').click()
    await expect(page.locator('.cart-total strong')).toHaveText('₹99')
    await page.reload()
    await expect(button(page, 'Charge')).toBeDisabled()
    await expect(page.locator('.cart-total strong')).toHaveText('—')
    await noTrace(page)
    await member(page).click()
    await find(page, 'Barcode')
    await confirm(page)
    await expect(page.locator('.cart-total strong')).toHaveText('₹99')
    await page.reload()
    await expect(button(page, 'Charge')).toBeDisabled()
    await button(page, 'Non-member').click()
    await page.reload()
    await expect(page.locator('.cart-total strong')).toHaveText('₹120')
    await expect(button(page, 'Charge')).toBeEnabled()
    expect((await store.today()).count).toBe(0)
  }, true, false, undefined, practiceMembers, practiceEntitlements)
})

async function reviewAgain(page: Page, amount: string, claimed: boolean) {
  await compare(page, ['Review membership', 'No sale was recorded'], modal(page))
  const released = claimed && page.waitForResponse('**/api/carts/unclaim')
  await button(page, 'Back to basket').click()
  if (released) expect((await released).ok()).toBe(true)
  await expect(button(page, 'Charge')).toBeDisabled()
  await expect(page.locator('.cart-total strong')).toHaveText('—')
  await button(page, 'Review discount').click()
  await expect(modal(page)).toContainText(amount + '.00')
  await button(page, 'Back to basket').click()
  await expect(page.locator('.cart-total strong')).toHaveText(amount)
}

test('OB-03D-03 · stale quote at Charge or cash confirmation retains the basket for fresh review', async ({ page }) => {
  let remaining = 20000
  await practice(page, async ({ store }) => {
    await scanFirst(page)
    await button(page, 'Add Cappuccino').click()
    await expect(page.locator('.cart-total strong')).toHaveText('₹99')
    remaining = 500
    await button(page, 'Charge').click()
    await reviewAgain(page, '₹103', false)
    await button(page, 'Charge').click()
    await expect(button(page, 'Confirm cash')).toBeEnabled()
    remaining = 300
    await button(page, 'Confirm cash').click()
    await reviewAgain(page, '₹105', true)
    expect((await store.today()).count).toBe(0)
    await button(page, 'Charge').click()
    await button(page, 'Confirm cash').click()
    await compare(page, ['Payment complete', '₹105.00'], modal(page))
    expect(await store.today()).toMatchObject({ count: 1, total: 10500 })
  }, true, false, undefined, practiceMembers, query => ({ ...practiceEntitlements(query)!, remaining }))
})

test('OB-03D-05 · mobile profile-only response never authorizes a price or a payment', async ({ page }) => {
  await practice(page, async ({ store }) => {
    await page.setViewportSize({ width: 375, height: 740 })
    const calls = observe(page)
    await page.route(endpoint, async route => {
      const response = await route.fetch()
      const json = await response.json()
      if (json.status === 'verified') json.details.checkout = false
      await route.fulfill({ response, json })
    })
    await ask(page, prompt)
    await find(page, 'Barcode', 'NUARK-P4M8CX')
    await button(page, 'Verify member').click()
    await compare(page, ['Aman', 'No preferences shared', 'Profile only', '17.5%'], modal(page))
    await expect(button(page, 'Review discount')).toHaveCount(0)
    await button(page, 'Back to basket').click()
    await button(page, 'Add Cappuccino').click()
    await page.getByRole('button', { name: /View order/ }).click()
    await expect(button(page, 'Member verified')).toBeEnabled()
    await expect(button(page, 'Charge')).toBeDisabled()
    await expect(page.locator('.cart-total strong')).toHaveText('—')
    await fits(page)
    await ask(page, 'Review split payment for this bill.')
    await expect(modal(page)).toContainText('Profile only')
    await button(page, 'Back to basket').click()
    expect(calls.join(' ')).not.toMatch(/Aman|P4M8CX|member-discount|\/api\/checkout\/validate|\/api\/assistant\/order/)
    await button(page, 'Non-member').click()
    await page.getByRole('button', { name: /View order/ }).click()
    await expect(button(page, 'Charge')).toBeEnabled()
    await expect(page.locator('.cart-total strong')).toHaveText('₹120')
    expect((await store.today()).count).toBe(0)
  }, true, false, undefined, practiceMembers, practiceEntitlements)
})
