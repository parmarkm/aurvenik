import { expect, test, type Page } from '@playwright/test'
import { catalog } from '../shared/catalog'
import { holdInputSchema, type Held } from '../shared/holds'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

async function simulateLoss(page: Page, committed: boolean) {
  const saved = new Map<string, Held>()
  const requests: string[] = []
  const products = catalog.map(item => ({ ...item, active: true }))
  await page.route('**/api/menu', route => route.fulfill({ json: { revision: 0, products } }))
  await page.route('**/api/checkout', () => { throw new Error('A hold cannot trigger checkout.') })
  await page.route('**/api/holds', route => {
    const request = route.request()
    if (request.method() === 'GET') return route.fulfill({ json: [...saved.values()] })
    const input = holdInputSchema.parse(request.postDataJSON())
    requests.push(request.postData()!)
    const held = { ...input, createdAt: '2026-12-13T09:30:00Z' }
    if (committed || requests.length > 1) saved.set(input.operationId, held)
    if (requests.length === 1) return route.abort()
    return route.fulfill({ json: held })
  })
  return { saved, requests }
}

async function submit(page: Page) {
  await page.goto('/')
  await button(page, 'Add Cappuccino').click()
  await button(page, 'Held orders').click()
  await page.getByLabel('Order label').fill('Table 4')
  await button(page, 'Hold order').click()
}

async function locked(page: Page) {
  const retry = button(page, 'Retry hold')
  await expect(retry).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(1)
  await expect(page.getByRole('dialog')).toContainText('Table 4')
  await expect(page.getByRole('button')).toHaveCount(1)
  await expect(page.getByRole('textbox')).toHaveCount(0)
  await expect(retry).toBeEnabled()
}

for (const committed of [true, false]) {
  const when = committed ? 'after save' : 'before save'
  test('a lost hold request ' + when + ' blocks edits and retries the original order after reload', async ({ page }) => {
    if (!committed) await page.setViewportSize({ width: 375, height: 740 })
    const { saved, requests } = await simulateLoss(page, committed)
    await submit(page)
    await locked(page)
    expect(saved.size).toBe(committed ? 1 : 0)
    await page.reload()
    await locked(page)
    expect(requests).toHaveLength(1)
    await button(page, 'Retry hold').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect(requests).toEqual([requests[0], requests[0]])
    expect(saved.size).toBe(1)
    await page.reload()
    await button(page, 'Held orders').click()
    await expect(button(page, 'Resume Table 4')).toBeEnabled()
  })
}

test('retry without reloading returns a fresh basket and keeps the saved order available', async ({ page }) => {
  const { saved, requests } = await simulateLoss(page, true)
  await submit(page)
  await locked(page)
  await button(page, 'Retry hold').click()
  await expect(button(page, 'Charge')).toBeDisabled()
  await button(page, 'Add Sourdough Loaf').click()
  await button(page, 'Held orders').click()
  await page.getByLabel('Order label').fill('Table 5')
  await button(page, 'Hold order').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(requests[0]).toEqual(requests[1])
  expect(saved.size).toBe(2)
  expect([...saved.values()]).toMatchObject([
    { label: 'Table 4', items: [{ productId: 'coffee' }] },
    { label: 'Table 5', items: [{ productId: 'bread' }] },
  ])
})

test('a stock rejection clears a pending hold after a lost request and restores basket editing', async ({ page }) => {
  await simulateLoss(page, false)
  await submit(page)
  await locked(page)
  await page.reload()
  await locked(page)
  const message = 'Reserved stock has expired or is unavailable.'
  await page.route('**/api/holds', route => route.request().method() === 'GET'
    ? route.fallback()
    : route.fulfill({ status: 422, json: { message } }))
  await button(page, 'Retry hold').click()
  await expect(page.getByRole('dialog')).toContainText(message)
  await button(page, 'Close').click()
  await expect(button(page, 'Remove Cappuccino')).toBeEnabled()
  await page.reload()
  await expect(button(page, 'Add Cappuccino')).toBeEnabled()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('unavailable held stock blocks cash confirmation and explains the rejection', async ({ page }) => {
  const { saved } = await simulateLoss(page, true)
  const operationId = 'c32258e3-09b3-4a65-bb32-490d685f67f1'
  saved.set(operationId, {
    operationId, createdAt: '2026-12-13T09:30:00Z', label: 'Table 4', service: 'Takeaway',
    menuRevision: 0, items: [{ productId: 'coffee', quantity: 1 }],
  })
  const message = 'There are fewer unreserved units at the outlet.'
  await page.route('**/api/checkout/readiness', route => route.fulfill({ json: { version: 1, status: 'ready', issues: [] } }))
  await page.route('**/api/checkout/validate', route => route.fulfill({ json: { ok: true } }))
  await page.route('**/api/holds/claim', route => route.fulfill({ status: 422, json: { message } }))
  await page.route('**/api/holds/release', () => { throw new Error('No payment was reserved.') })
  await page.goto('/')
  await button(page, 'Held orders').click()
  await button(page, 'Resume Table 4').click()
  await button(page, 'Resume order').click()
  await button(page, 'Charge').click()
  await expect(page.getByRole('dialog', { name: 'Check outlet stock' })).toContainText(message)
  await expect(button(page, 'Confirm cash')).toHaveCount(0)
  await button(page, 'Review order').click()
  await expect(button(page, 'Charge')).toBeEnabled()
})
