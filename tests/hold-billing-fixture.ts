import { catalog } from '../shared/catalog'
import type { Held } from '../shared/holds'
import { expect, type Page } from '@playwright/test'
import { checkoutSchema, type Checkout } from '../shared/contracts'
import { defaultPaymentPolicy } from '../shared/paymentSettings'

export async function mockHoldReview(page: Page, expected: (input: Checkout) => void) {
  await page.route('**/api/checkout/readiness', route => {
    const { holdRevision, ...body } = route.request().postDataJSON()
    if (holdRevision !== undefined) expect(holdRevision).toBe(0)
    expected(checkoutSchema.parse(body))
    return route.fulfill({ json: { version: 1, status: 'ready', issues: [] } })
  })
  await page.route('**/api/checkout/validate', route => {
    expect(route.request().method()).toBe('POST')
    expected(checkoutSchema.parse(route.request().postDataJSON()))
    return route.fulfill({ json: { ok: true } })
  })
  await page.route('**/api/payment-modes', route => route.fulfill({ json: defaultPaymentPolicy() }))
}

export async function mockCash(page: Page, saved: Held[]) {
  const coffee = { productId: 'coffee', quantity: 1 }
  const bread = { productId: 'bread', quantity: 1 }
  const createdAt = saved[0]?.createdAt ?? '2026-12-13T09:30:00Z'
  await mockHoldReview(page, input => {
    expect(input).toEqual({ operationId: saved[0].operationId, menuRevision: 0, service: 'Takeaway', items: [coffee, bread] })
  })
  const checkouts: Checkout[] = []
  let claimId = ''
  await page.route('**/api/holds/claim', route => {
    claimId = route.request().postDataJSON().claimId
    expect(route.request().postDataJSON()).toEqual({
      operationId: saved[0].operationId, claimId: expect.any(String),
      reviewed: { menuRevision: 0, service: 'Takeaway', items: [coffee, bread] },
    })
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
