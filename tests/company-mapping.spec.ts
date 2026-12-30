import { stockCoffee, payReviewed } from './cleared-sale'
import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import type { openStore } from '../server/store'
import { button } from './batch-fixture'
import { askOwner, legalName, ownerPractice } from './company-fixture'
import { prepareSites } from './sites-fixture'
import { openWorkspace } from './workspace'

type Store = Awaited<ReturnType<typeof openStore>>
const gstin = '27ABCDE1234F1Z5'
const preview = (page: Page) => page.getByRole('region', { name: 'Record mapping' })

function sellCoffee(store: Store) {
  return payReviewed(store, {
    operationId: randomUUID(), service: 'Dine in', items: [{ productId: 'coffee', quantity: 1 }],
  })
}

async function prepareHistory(store: Store) {
  await stockCoffee(store)
  const first = await sellCoffee(store)
  const year = new Intl.DateTimeFormat('en-IN', { year: 'numeric', timeZone: 'Asia/Kolkata' })
    .format(new Date(first.createdAt))
  const { cafe } = await prepareSites(store)
  await store.company.recordRegistration({
    id: randomUUID(), siteId: cafe.id, gstin, status: 'registered',
    from: year + '-01-01', through: year + '-12-31',
  }, 'fixture-owner')
  return first
}

async function snapshot(store: Store) {
  return {
    sales: await store.today(),
    events: await store.activity.read({ search: '' }),
    registrations: await store.company.registrations(),
    stock: (await store.batches.read()).plans,
  }
}

async function readMapping(page: Page, action: () => Promise<void>) {
  const response = page.waitForResponse(reply => new URL(reply.url()).pathname === '/api/company/mapping')
  await action()
  const result = await response
  expect(result.request().method()).toBe('GET')
  expect(result.ok()).toBe(true)
  await expect(button(page, 'Refresh mapping')).toBeEnabled()
  return result.json()
}

async function comparePreviews(page: Page, width: number) {
  await openWorkspace(page, 'Settings')
  const initial = await readMapping(page, () => button(page, 'Preview mapping').press('Enter'))
  for (const value of [legalName, 'Receipt #1', 'CAF', gstin, '₹120']) {
    await expect(preview(page)).toContainText(value)
  }
  await page.reload()
  const prompted = await readMapping(page, () => askOwner(page, 'Preview existing record mapping'))
  expect(prompted).toEqual(initial)
  await expect(preview(page)).toContainText('Receipt #1')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
  const repeated = await readMapping(page, () => button(page, 'Refresh mapping').click())
  expect(repeated).toEqual(initial)
}

for (const width of [320, 1280]) {
  test('ORG-005 compares read-only mapping by screen and prompt at ' + width + 'px', async ({ page }) => {
    await page.setViewportSize({ width, height: 830 })
    await ownerPractice(page, async store => {
      const first = await prepareHistory(store)
      const before = await snapshot(store)
      await comparePreviews(page, width)
      expect(await snapshot(store)).toEqual(before)
      const second = await sellCoffee(store)
      expect(second.number).toBe(2)
      const updated = await snapshot(store)
      await readMapping(page, () => button(page, 'Refresh mapping').press('Enter'))
      for (const value of ['Receipt #1', 'Receipt #2', '₹240']) {
        await expect(preview(page)).toContainText(value)
      }
      expect(await snapshot(store)).toEqual(updated)
      expect(updated.sales.sales).toEqual([second, first])
    })
  })
}
