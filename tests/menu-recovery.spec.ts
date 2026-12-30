import { openWorkspace } from './workspace'
import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import { catalog } from '../shared/catalog'
import { defaultSettings } from '../shared/settings'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

test('a pre-menu pending checkout retries its exact payload, then requires price review on a stale result', async ({ page }) => {
  const products = catalog.map(item => ({ ...item, price: 13000, active: true }))
  await page.route('**/api/menu', route => route.fulfill({ json: { revision: 1, products } }))
  const pending = { operationId: randomUUID(), service: 'Dine in', items: [{ productId: 'coffee', quantity: 1 }] }
  await page.addInitScript(value => sessionStorage.setItem('staff.fixture-owner:aurvenik.pending.cash.v1', JSON.stringify(value)), pending)
  const submissions: unknown[] = []
  await page.route('**/api/checkout/readiness', route => route.fulfill({ json: { version: 1, status: 'ready', issues: [] } }))
  await page.route('**/api/checkout/validate', route => route.fulfill({ json: { ok: true } }))
  await page.route('**/api/checkout', route => {
    submissions.push(route.request().postDataJSON())
    return route.fulfill({ status: 412, json: { message: 'Refresh' } })
  })
  await page.goto('/')
  await button(page, 'Retry checkout').click()
  await button(page, 'Refresh and review').click()
  expect(submissions).toEqual([pending])
  await expect(page.getByRole('complementary')).toContainText('₹130')
  await button(page, 'Charge').click()
  await button(page, 'Confirm cash').click()
  await expect(button(page, 'Refresh and review')).toBeVisible()
  expect(submissions).toEqual([pending, { ...pending, menuRevision: 1 }])
})

async function slowProposal(page: Page) {
  const ai = { ...defaultSettings.ai, enabled: true, model: 'default', catalog: 'info' }
  await page.route('**/api/settings', route => route.fulfill({ json: { ...defaultSettings, ai } }))
  const endpoint = '**/api/assistant/menu'
  let release = () => {}
  const pending = new Promise<void>(resolve => { release = resolve })
  await page.route(endpoint, async route => {
    await pending
    await route.fulfill({ json: { ...catalog[0], active: true, price: 13000 } })
  })
  await page.goto('/')
  await openWorkspace(page, 'Menu items')
  await button(page, 'Edit with AI').click()
  await page.getByLabel('Menu instructions').fill('Set Cappuccino to ₹130')
  const arrival = page.waitForRequest(endpoint)
  await button(page, 'Review change').click()
  await arrival
  return async () => {
    const response = page.waitForResponse(endpoint)
    release()
    await (await response).finished()
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  }
}

test('late menu suggestions cannot replace the item being edited manually', async ({ page }) => {
  const reply = await slowProposal(page)
  await button(page, 'Edit Masala Chai').click()
  await reply()
  await expect(page.getByLabel('Item name')).toHaveValue('Masala Chai')
  await expect(page.getByRole('dialog')).toContainText('Masala Chai')
  await expect(page.getByRole('dialog')).not.toContainText('Cappuccino')
})

test('closing menu AI before its response prevents the dialog from opening', async ({ page }) => {
  const reply = await slowProposal(page)
  await button(page, 'Edit with AI').click()
  await reply()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('a price change before Charge requires a refreshed basket before taking cash', async ({ page }) => {
  let revision = 0
  await page.route('**/api/menu', route => {
    const products = catalog.map(p => ({ ...p, active: true, price: revision ? 13500 : p.price }))
    return route.fulfill({ json: { revision, products } })
  })
  await page.goto('/')
  await button(page, 'Add Cappuccino').click()
  revision++
  await button(page, 'Charge').click()
  await button(page, 'Refresh and review').click()
  await expect(page.getByRole('complementary')).toContainText('₹135')
  await expect(button(page, 'Confirm cash')).not.toBeVisible()
  await button(page, 'Charge').click()
  await expect(page.getByRole('dialog')).toContainText('₹135')
})
