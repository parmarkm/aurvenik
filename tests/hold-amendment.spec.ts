import { expect, test, type Page } from '@playwright/test'
import { ask } from './practice-day/setup'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const review = 'Review kitchen amendment'
const label = 'Table 4'

async function start(page: Page) {
  await page.goto('/')
  await button(page, 'Add Cappuccino').click()
  await button(page, 'Add Cappuccino').click()
  await button(page, 'Held orders').click()
  await page.getByLabel('Order label').fill(label)
  await button(page, 'Hold order').click()
  await button(page, 'Held orders').click()
  await button(page, 'Resume ' + label).click()
  await button(page, 'Resume order').click()
  await button(page, 'Decrease Cappuccino').click()
  await expect(button(page, 'Charge')).toBeDisabled()
}

async function checkReview(page: Page) {
  const dialog = page.getByRole('dialog', { name: 'Kitchen amendment' })
  await expect(dialog).toContainText(label)
  await expect(dialog).toContainText('Cappuccino')
  await expect(dialog).toContainText('2 → 1')
  await expect(button(page, 'Confirm amendment')).toBeEnabled()
}

async function printBoth(page: Page) {
  await page.evaluate(() => {
    window.print = () => { document.documentElement.dataset.printed = document.querySelector('[data-print-ticket]')?.textContent ?? '' }
  })
  await button(page, 'Held orders').click()
  await button(page, 'Kitchen ticket for ' + label).click()
  const ticket = page.locator('[data-print-ticket]')
  await expect(ticket).toContainText('Current instructions')
  await expect(ticket).toContainText('1 × Cappuccino')
  await expect(ticket).not.toContainText('₹')
  await button(page, 'Print ticket').click()
  await expect(page.locator('html')).toHaveAttribute('data-printed', /2 → 1/)
  await page.getByLabel('Ticket history').selectOption('0')
  await expect(ticket).toContainText('2 × Cappuccino')
  await button(page, 'Print ticket').click()
  await expect(page.locator('html')).toHaveAttribute('data-printed', /Original ticket/)
  await button(page, 'Close').click()
}

test('OB-02A manual and model-free review, lost reply, retry, reprint and payment', async ({ page }) => {
  const requests: string[] = []
  page.on('request', req => {
    if (req.url().endsWith('/api/holds/amend')) requests.push(req.postData()!)
  })
  await start(page)
  await button(page, review).click()
  await checkReview(page)
  await button(page, 'Cancel').click()
  await ask(page, review + ' for Table 5')
  await expect(page.getByRole('alert')).toContainText('matching held order')
  await button(page, 'Back to order').click()
  await ask(page, review + ' for ' + label)
  await checkReview(page)
  expect(requests).toEqual([])
  await page.route('**/api/holds/amend', async route => {
    const response = await route.fetch()
    expect(response.ok(), await response.text()).toBeTruthy()
    await route.abort()
  }, { times: 1 })
  await button(page, 'Confirm amendment').click()
  await expect(button(page, 'Retry amendment')).toBeVisible()
  await page.reload()
  await button(page, 'Retry amendment').click()
  await expect(button(page, 'Charge')).toBeEnabled()
  await printBoth(page)
  expect(requests).toEqual([requests[0], requests[0]])
  await button(page, 'Charge').click()
  await button(page, 'Confirm cash').click()
  await expect(page.getByRole('dialog')).toContainText('Payment complete')
  await expect(page.getByRole('dialog')).toContainText('₹120')
})

test('OB-02A mobile manual confirmation and a second intentional edit', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 })
  await page.goto('/')
  await button(page, 'Add Cappuccino').click()
  await button(page, 'Held orders').click()
  await page.getByLabel('Order label').fill('Mobile 4')
  await button(page, 'Hold order').click()
  await button(page, 'Held orders').click()
  await button(page, 'Resume Mobile 4').click()
  await button(page, 'Resume order').click()
  await page.getByRole('button', { name: /^View order/ }).click()
  for (const [verb, expected] of [['Increase', '1 → 2'], ['Decrease', '2 → 1']]) {
    await button(page, verb + ' Cappuccino').click()
    await button(page, review).click()
    await expect(page.getByRole('dialog')).toContainText(expected)
    await button(page, 'Confirm amendment').focus()
    await page.keyboard.press('Enter')
    await expect(button(page, 'Charge')).toBeEnabled()
  }
  await button(page, 'Held orders').click()
  await button(page, 'Kitchen ticket for Mobile 4').click()
  await expect(page.getByLabel('Ticket history').locator('option')).toHaveCount(3)
  await expect(page.locator('[data-print-ticket]')).toContainText('Amendment 2')
  await expect(page.locator('[data-print-ticket]')).toContainText('Current instructions')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})
