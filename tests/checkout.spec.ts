import { openWorkspace } from './workspace'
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
  await openWorkspace(page, 'Sales')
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

async function snapshotSettings(page: Page, sections: string[]) {
  const settings = await (await page.request.get('/api/settings')).json()
  return async () => {
    for (const key of sections) {
      const result = await page.request.put('/api/settings/' + key, { data: settings[key] })
      await expect(result).toBeOK()
    }
  }
}

async function saveSettings(page: Page) {
  await button(page, 'Save changes').click()
  await expect(page.getByText('Changes saved', { exact: true })).toBeVisible()
}

test('settings preserve the current basket and apply the new service to the next order', async ({ page }) => {
  const restore = await snapshotSettings(page, ['general', 'receipt'])
  try {
    await page.goto('/')
    await addOrder(page)
    await openWorkspace(page, 'Settings')
    await page.getByLabel('Business name').fill('Cedar Café')
    await button(page, 'Takeaway').click()
    await saveSettings(page)
    await button(page, 'Receipts').click()
    await page.getByLabel('Receipt footer').fill('See you soon!')
    await saveSettings(page)
    await button(page, 'Point of sale').click()
    await expect(button(page, 'Dine in')).toHaveAttribute('aria-pressed', 'true')
    await payCash(page)
    const receipt = page.getByRole('dialog')
    await expect(receipt).toContainText('Cedar Café')
    await expect(receipt).toContainText('₹180')
    await expect(receipt).toContainText('See you soon!')
    await button(page, 'New order').click()
    await expect(button(page, 'Takeaway')).toHaveAttribute('aria-pressed', 'true')
  } finally {
    await restore()
  }
})

async function mockLegacyCounter(page: Page) {
  const { defaultSettings } = await import('../shared/settings')
  const baseUrl = 'http://127.0.0.1:11434'
  let ai = { enabled: false, baseUrl, model: '' }
  await page.route('**/api/settings', route => route.fulfill({ json: { ...defaultSettings, ai } }))
  await page.route('**/api/status', route => route.fulfill({ json: { assistant: ai.enabled } }))
  await page.route('**/api/settings/ai/test', route => {
    expect(route.request().postDataJSON()).toEqual({ baseUrl })
    return route.fulfill({ json: { state: 'ready', catalog: 'tags', models: ['default'], requiresKey: false } })
  })
  await page.route('**/api/settings/ai', route => {
    expect(route.request().method()).toBe('PUT')
    ai = route.request().postDataJSON()
    expect(ai).toMatchObject({ model: 'default', baseUrl, catalog: 'tags', requiresKey: false })
    return route.fulfill({ json: { ...defaultSettings, ai } })
  })
}

test('mobile AI settings allow discarding drafts and enabling or disabling the assistant', async ({ page }) => {
  await mockLegacyCounter(page)
  await page.setViewportSize({ width: 375, height: 740 })
  await page.goto('/')
  await button(page, 'Ask AI').click()
  await button(page, 'AI settings').click()
  const port = page.getByLabel('Port')
  await expect(port).toHaveValue('11434')
  await port.fill('5000')
  await button(page, 'Discard').click()
  await expect(port).toHaveValue('11434')
  await button(page, 'Test connection').click()
  await expect(button(page, 'Test model')).toBeEnabled()
  await expect(page.getByLabel('API key')).not.toBeVisible()
  const toggle = page.getByRole('switch', { name: 'Enable AI' })
  await toggle.click()
  await saveSettings(page)
  await button(page, 'Ask AI').click()
  await expect(page.getByRole('dialog').getByRole('textbox')).toBeVisible()
  await button(page, 'Close').click()
  await toggle.click()
  await saveSettings(page)
  await button(page, 'Ask AI').click()
  await expect(page.getByRole('dialog')).toContainText('isn’t configured')
})
