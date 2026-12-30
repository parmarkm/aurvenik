import { mockHoldReview } from './hold-billing-fixture'
import { expect, test, type Page, type Route } from '@playwright/test'
import { z } from 'zod'
import { catalog } from '../shared/catalog'
import { checkoutSchema, type Checkout } from '../shared/contracts'
import type { Held } from '../shared/holds'
import { defaultSettings } from '../shared/settings'

const held: Held = {
  label: 'Table 4', createdAt: '2026-12-13T09:30:00Z', operationId: 'c32258e3-09b3-4a65-bb32-490d685f67f1',
  menuRevision: 0, items: [{ productId: 'coffee', quantity: 1 }], service: 'Takeaway',
}
const claim = z.strictObject({ operationId: z.literal(held.operationId), claimId: z.uuid() })
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

function register() {
  return { owner: '', claims: [] as string[], releases: [] as string[], checkouts: [] as Checkout[] }
}

type Register = ReturnType<typeof register>

function reservation(route: Route, state: Register, offline: boolean) {
  expect(route.request().method()).toBe('POST')
  const { reviewed, ...input } = route.request().postDataJSON()
  expect(reviewed).toEqual({ menuRevision: 0, service: held.service, items: held.items })
  const { claimId } = claim.parse(input)
  state.claims.push(claimId)
  if (offline) return route.fulfill({ status: 503, json: { message: 'Service unavailable.' } })
  if (state.owner && state.owner !== claimId) {
    return route.fulfill({ status: 409, json: { message: 'Another counter is taking payment.' } })
  }
  state.owner = claimId
  return route.fulfill({ json: { seconds: 120 } })
}

function release(route: Route, state: Register) {
  expect(route.request().method()).toBe('POST')
  const { claimId } = claim.parse(route.request().postDataJSON())
  expect(claimId).toBe(state.owner)
  state.releases.push(claimId)
  state.owner = ''
  return route.fulfill({ json: { released: true } })
}

function payment(route: Route, state: Register, loseReply: boolean) {
  expect(route.request().method()).toBe('POST')
  const input = checkoutSchema.parse(route.request().postDataJSON())
  state.checkouts.push(input)
  if (loseReply && state.checkouts.length === 1) return route.abort()
  const lines = [{ ...catalog[0], productId: 'coffee', quantity: 1 }]
  return route.fulfill({ json: {
    operationId: input.operationId, service: input.service, lines, total: 12000, number: 9, createdAt: held.createdAt,
  } })
}

async function open(page: Page, state = register(), { offline = false, loseReply = false } = {}) {
  const products = catalog.map(item => ({ ...item, active: true }))
  await page.route('**/api/**', route => { throw new Error('Unexpected request ' + route.request().url()) })
  await page.route('**/api/menu', route => route.fulfill({ json: { revision: 0, products } }))
  await page.route('**/api/settings', route => route.fulfill({ json: defaultSettings }))
  await page.route('**/api/holds', route => {
    expect(route.request().method()).toBe('GET')
    return route.fulfill({ json: [held] })
  })
  await mockHoldReview(page, input => expect(input.items).toEqual(held.items))
  await page.route('**/api/holds/claim', route => reservation(route, state, offline))
  await page.route('**/api/holds/release', route => release(route, state))
  await page.route('**/api/checkout', route => payment(route, state, loseReply))
  await page.goto('/')
  return state
}

async function resume(page: Page) {
  await button(page, 'Held orders').click()
  await button(page, 'Resume Table 4').click()
  await button(page, 'Resume order').click()
  await expect(button(page, 'Remove Cappuccino')).toBeVisible()
}

async function unavailable(page: Page) {
  await expect(page.getByRole('dialog', { name: 'Payment unavailable' })).toBeVisible()
  await expect(button(page, 'Confirm cash')).toHaveCount(0)
  await button(page, 'Close').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
}

test('only one window can collect cash until that cashier cancels', async ({ page, browser, baseURL }) => {
  const other = await browser.newPage({ baseURL })
  try {
    const state = await open(page)
    await open(other, state)
    await Promise.all([resume(page), resume(other)])
    await button(page, 'Charge').click()
    await expect(button(page, 'Confirm cash')).toBeEnabled()
    await button(other, 'Charge').click()
    await unavailable(other)
    expect(state.claims).toHaveLength(2)
    expect(state.claims[0]).not.toBe(state.claims[1])
    expect(state.releases).toEqual([])
    await button(page, 'Cancel').click()
    await expect.poll(() => state.releases).toEqual([state.claims[0]])
    await other.reload()
    await resume(other)
    await button(other, 'Charge').click()
    await expect(button(other, 'Confirm cash')).toBeEnabled()
    expect(state.owner).toBe(state.claims[2])
    expect(state.checkouts).toEqual([])
  } finally {
    await other.close()
  }
})

test('a failed reservation never allows cash confirmation', async ({ page }) => {
  const state = await open(page, register(), { offline: true })
  await resume(page)
  let respond!: () => void
  const pending = new Promise<void>(resolve => { respond = resolve })
  await page.route('**/api/holds/claim', async route => {
    await pending
    await route.fallback()
  })
  const sent = page.waitForRequest('**/api/holds/claim')
  await button(page, 'Charge').click()
  await sent
  await expect(button(page, 'Confirm cash')).toHaveCount(0)
  respond()
  await unavailable(page)
  expect(state.claims).toHaveLength(1)
  expect(state.checkouts).toEqual([])
})

test('an idle confirmation closes before the server reservation expires', async ({ page }) => {
  await page.clock.install()
  const state = await open(page)
  await resume(page)
  await button(page, 'Charge').click()
  await expect(button(page, 'Confirm cash')).toBeEnabled()
  await page.clock.runFor(95_000)
  await unavailable(page)
  expect(state.checkouts).toEqual([])
})

test('reload and retry use the same checkout and claim after a lost reply', async ({ page }) => {
  const state = await open(page, register(), { loseReply: true })
  await resume(page)
  await button(page, 'Charge').click()
  await button(page, 'Confirm cash').click()
  await expect(button(page, 'Retry checkout')).toBeVisible()
  await page.reload()
  await button(page, 'Retry checkout').click()
  await expect(page.getByRole('dialog', { name: 'Payment complete' })).toBeVisible()
  expect(state.claims).toHaveLength(1)
  expect(state.releases).toEqual([])
  const { operationId, menuRevision, items, service } = held
  const expected = { operationId, menuRevision, items, service, claimId: state.claims[0] }
  expect(state.checkouts).toEqual([expected, expected])
})

test('a new walk-in sale requires no held order reservation', async ({ page }) => {
  const state = await open(page)
  await button(page, 'Add Cappuccino').click()
  await button(page, 'Charge').click()
  await button(page, 'Confirm cash').click()
  await expect(page.getByRole('dialog', { name: 'Payment complete' })).toBeVisible()
  expect(state.claims).toEqual([])
  expect(state.checkouts).toHaveLength(1)
  expect(state.checkouts[0]).not.toHaveProperty('claimId')
})
