import { expect, test, type Page } from '@playwright/test'
import { catalog } from '../shared/catalog'
import type { Held } from '../shared/holds'
import { defaultSettings } from '../shared/settings'

const held: Held = {
  operationId: 'c32258e3-09b3-4a65-bb32-490d685f67f1', label: 'Table 4',
  menuRevision: 0, service: 'Takeaway', createdAt: '2026-12-13T04:52:00Z',
  items: [{ productId: 'coffee', quantity: 2 }],
}
const ticket = {
  number: 42, label: held.label, service: held.service, createdAt: held.createdAt,
  lines: [{ name: 'Cappuccino', quantity: 2 }],
}
const ai = { ...defaultSettings.ai, enabled: true, model: 'default', catalog: 'info' }
const menu = { revision: 0, products: catalog.map(product => ({ ...product, active: true })) }
const allowedReads = new Map<string, unknown>([
  ['/api/menu', menu], ['/api/holds', [held]],
  ['/api/settings', { ...defaultSettings, ai }], ['/api/status', { assistant: true }],
])
const ticketPath = '**/api/holds/' + held.operationId + '/ticket'
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    let count = 0
    window.print = () => { document.documentElement.dataset.prints = String(++count) }
  })
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname
    expect(route.request().method(), 'A kitchen ticket must never write to ' + path).toBe('GET')
    expect(allowedReads.has(path), path).toBe(true)
    return route.fulfill({ json: allowedReads.get(path) })
  })
})

async function setup(page: Page, lines = ticket.lines) {
  let count = 0
  await page.route(ticketPath, route => {
    expect(route.request().method()).toBe('GET')
    count++
    return route.fulfill({ json: { ...ticket, lines } })
  })
  await page.goto('/')
  return () => count
}

async function openManually(page: Page) {
  await button(page, 'Held orders').click()
  await button(page, 'Kitchen ticket for Table 4').click()
  await expect(page.getByRole('dialog', { name: 'Kitchen ticket' })).toBeVisible()
}

async function checkPreview(page: Page) {
  const dialog = page.getByRole('dialog', { name: 'Kitchen ticket' })
  for (const expected of ['KOT #0042', 'Table 4', 'Takeaway', '10:22', /2\s*×\s*Cappuccino/]) {
    await expect(dialog).toContainText(expected)
  }
  await expect(dialog).not.toContainText(/₹|INR|Sourdough Loaf/)
  await expect(button(page, 'Print ticket')).toBeEnabled()
  await expect(page.locator('html')).not.toHaveAttribute('data-prints')
}

test('a manual kitchen ticket can be reprinted after a fresh check without touching the current basket', async ({ page }) => {
  const reads = await setup(page)
  await button(page, 'Add Sourdough Loaf').click()
  await openManually(page)
  await checkPreview(page)
  const before = reads()
  expect(before).toBeGreaterThan(0)
  for (const count of [1, 2]) {
    await button(page, 'Print ticket').click()
    await expect(page.locator('html')).toHaveAttribute('data-prints', String(count))
    expect(reads()).toBe(before + count)
    await expect(page.getByRole('dialog')).toContainText('KOT #0042')
  }
  await button(page, 'Close').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(button(page, 'Remove Sourdough Loaf')).toBeVisible()
  await expect(button(page, 'Remove Cappuccino')).toHaveCount(0)
})

async function requestTicket(page: Page) {
  const prompt = 'Print kitchen ticket for Table 4'
  const calls: string[] = []
  const result = { action: 'ticket', label: held.label }
  for (const [path, json] of [['/api/assistant', { task: 'hold' }], ['/api/assistant/hold', result]] as const) {
    await page.route('**' + path, route => {
      expect(route.request().method()).toBe('POST')
      expect(route.request().postDataJSON()).toEqual({ prompt })
      calls.push(path)
      return route.fulfill({ json })
    })
  }
  await button(page, 'Ask AI').click()
  await page.getByLabel('AI request').fill(prompt)
  await button(page, 'Ask').click()
  return calls
}

test('mobile Ask AI previews the same ticket and leaves printing to the cashier', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  const reads = await setup(page)
  const calls = await requestTicket(page)
  await checkPreview(page)
  expect(calls).toEqual(['/api/assistant', '/api/assistant/hold'])
  const before = reads()
  await button(page, 'Print ticket').click()
  await expect(page.locator('html')).toHaveAttribute('data-prints', '1')
  expect(reads()).toBe(before + 1)
  await button(page, 'Close').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('if the hold closes after preview the server warning replaces the print action', async ({ page }) => {
  await setup(page)
  await openManually(page)
  await checkPreview(page)
  const message = 'Table 4 is no longer held.'
  await page.route(ticketPath, route => {
    expect(route.request().method()).toBe('GET')
    return route.fulfill({ status: 409, json: { message } })
  })
  await button(page, 'Print ticket').click()
  await expect(page.getByRole('alert')).toContainText(message)
  await expect(page.locator('html')).not.toHaveAttribute('data-prints')
})

test('print media includes all 100 kitchen lines without amounts, controls or the counter', async ({ page }) => {
  const lines = Array.from({ length: 100 }, (_, index) => ({ name: 'Dish ' + (index + 1), quantity: 2 }))
  await setup(page, lines)
  await openManually(page)
  await expect(page.getByRole('dialog')).toContainText('Dish 100')
  await page.emulateMedia({ media: 'print' })
  await expect(page.locator('#root')).toBeHidden()
  await expect(page.getByRole('button')).toHaveCount(0)
  const paper = page.getByRole('dialog')
  await expect(paper).toHaveCSS('overflow', 'visible')
  await expect(paper).toHaveCSS('position', 'static')
  await expect(page.locator('body')).toHaveCSS('overflow', 'visible')
  const text = await paper.innerText()
  expect(text).toContain('KOT #0042')
  expect(text).toContain(held.label)
  expect(text).not.toMatch(/₹|INR|Paid in cash/)
  expect(text.match(/2\s*×\s*Dish \d+/g)).toHaveLength(100)
})
