import { expect, test, type Page } from '@playwright/test'
import { catalog } from '../shared/catalog'
import { checkoutSchema, type Checkout } from '../shared/contracts'
import { holdInputSchema, type Held } from '../shared/holds'
import { defaultSettings } from '../shared/settings'

const label = 'Table 4'
const createdAt = '2026-12-13T09:30:00Z'
const coffee = { productId: 'coffee', quantity: 1 }
const bread = { productId: 'bread', quantity: 1 }
const assistant = '**/api/assistant/hold'
const held: Held = {
  label, createdAt, operationId: 'c32258e3-09b3-4a65-bb32-490d685f67f1',
  menuRevision: 0, items: [coffee], service: 'Takeaway',
}

function button(page: Page, name: string) {
  return page.getByRole('button', { name, exact: true })
}

async function openHolds(page: Page) {
  await button(page, 'Held orders').click()
  await expect(page.getByRole('dialog', { name: 'Held orders' })).toBeVisible()
}

async function prompt(page: Page, text: string) {
  await page.getByRole('textbox', { name: 'Held order instructions' }).fill(text)
  await button(page, 'Review request').click()
}

async function suggest(page: Page, action: 'hold' | 'resume' | 'discard') {
  const text = action === 'hold' ? 'Hold this order as ' + label : action + ' ' + label
  await page.route(assistant, route => {
    expect(route.request().postDataJSON()).toEqual({ prompt: text })
    return route.fulfill({ json: { action, label } })
  })
  await prompt(page, text)
}

test.beforeEach(async ({ page }) => {
  const ai = { ...defaultSettings.ai, enabled: true, model: 'default', catalog: 'info' }
  const products = catalog.map(product => ({ ...product, active: true }))
  await page.route('**/api/**', route => { throw new Error('Unexpected request ' + route.request().url()) })
  await page.route('**/api/menu', route => route.fulfill({ json: { revision: 0, products } }))
  await page.route('**/api/settings', route => route.fulfill({ json: { ...defaultSettings, ai } }))
  await page.route('**/api/status', route => route.fulfill({ json: { assistant: true } }))
})

async function counter(page: Page, saved: Held[] = []) {
  const discarded: string[] = []
  await page.route('**/api/holds', route => {
    if (route.request().method() === 'GET') return route.fulfill({ json: saved })
    expect(route.request().method()).toBe('POST')
    const input = holdInputSchema.parse(route.request().postDataJSON())
    const order = { ...input, createdAt }
    saved.push(order)
    return route.fulfill({ json: order })
  })
  await page.route('**/api/holds/discard', route => {
    const operationId = saved[0]?.operationId
    expect(route.request().method()).toBe('POST')
    expect(route.request().postDataJSON()).toEqual({ operationId })
    discarded.push(operationId)
    saved.shift()
    return route.fulfill({ json: { operationId } })
  })
  await page.goto('/')
  return { saved, discarded }
}

async function mockCash(page: Page, saved: Held[]) {
  const checkouts: Checkout[] = []
  let claimId = ''
  await page.route('**/api/holds/claim', route => {
    claimId = route.request().postDataJSON().claimId
    expect(route.request().postDataJSON()).toEqual({ operationId: saved[0].operationId, claimId: expect.any(String) })
    return route.fulfill({ json: { seconds: 120 } })
  })
  await page.route('**/api/checkout', route => {
    const input = checkoutSchema.parse(route.request().postDataJSON())
    expect(input).toEqual({
      operationId: saved[0].operationId, claimId, menuRevision: 0, service: 'Takeaway', items: [coffee, bread],
    })
    checkouts.push(input)
    saved.shift()
    const lines = input.items.map(line => ({ ...line, ...catalog.find(p => p.id === line.productId)! }))
    return route.fulfill({ json: { ...input, number: 32, createdAt, lines, total: 18000 } })
  })
  return checkouts
}

test('a manual hold can be resumed by prompt, edited and paid under the same ID', async ({ page }) => {
  const { saved, discarded } = await counter(page)
  const checkouts = await mockCash(page, saved)
  await button(page, 'Takeaway').click()
  await button(page, 'Add Cappuccino').click()
  await openHolds(page)
  await page.getByLabel('Order label').fill(label)
  await button(page, 'Hold order').click()
  await expect(button(page, 'Charge')).toBeDisabled()
  expect(saved).toMatchObject([{ label, items: [coffee], service: 'Takeaway' }])
  await openHolds(page)
  await suggest(page, 'resume')
  await expect(button(page, 'Resume order')).toBeVisible()
  expect(checkouts).toHaveLength(0)
  await button(page, 'Resume order').click()
  await expect(button(page, 'Takeaway')).toHaveAttribute('aria-pressed', 'true')
  await button(page, 'Add Sourdough Loaf').click()
  await button(page, 'Charge').click()
  await button(page, 'Confirm cash').click()
  await expect(page.getByRole('dialog')).toContainText('Payment complete')
  expect(checkouts).toHaveLength(1)
  expect(discarded).toEqual([])
})

test('mobile hold by prompt and manual discard each wait for confirmation', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 })
  const { saved, discarded } = await counter(page)
  await button(page, 'Add Cappuccino').click()
  await openHolds(page)
  await suggest(page, 'hold')
  await expect(page.getByLabel('Order label')).toHaveValue(label)
  expect(saved).toEqual([])
  await button(page, 'Hold order').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(saved).toMatchObject([{ label, items: [coffee] }])
  const id = saved[0].operationId
  await openHolds(page)
  await button(page, 'Discard Table 4').click()
  await expect(button(page, 'Discard order')).toBeVisible()
  expect(discarded).toEqual([])
  await button(page, 'Discard order').click()
  await expect.poll(() => discarded).toEqual([id])
  expect(saved).toEqual([])
})

test('manual resume still works during an assistant outage', async ({ page }) => {
  await page.route(assistant, route => route.fulfill({ status: 503, json: { message: 'AI unavailable' } }))
  await counter(page, [held])
  await openHolds(page)
  await prompt(page, 'Resume Table 4')
  await expect(page.getByText('AI unavailable')).toBeVisible()
  await button(page, 'Resume Table 4').click()
  await button(page, 'Resume order').click()
  await expect(button(page, 'Remove Cappuccino')).toBeVisible()
})

test('resuming cannot overwrite an active basket', async ({ page }) => {
  const { saved } = await counter(page, [held])
  await button(page, 'Add Sourdough Loaf').click()
  await openHolds(page)
  const resume = button(page, 'Resume Table 4')
  await expect(resume).toBeVisible()
  if (await resume.isEnabled()) {
    await resume.click()
    await expect(button(page, 'Resume order')).toBeDisabled()
  }
  await button(page, 'Close').click()
  await expect(button(page, 'Remove Sourdough Loaf')).toBeVisible()
  await expect(button(page, 'Remove Cappuccino')).toHaveCount(0)
  expect(saved).toEqual([held])
})
