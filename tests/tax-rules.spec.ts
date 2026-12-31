import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import type { openStore } from '../server/store'
import { button } from './batch-fixture'
import { askOwner, ownerPractice } from './company-fixture'
import { prepareSites } from './sites-fixture'
import { openWorkspace } from './workspace'

type Store = Awaited<ReturnType<typeof openStore>>
const field = (page: Page, name: string) => page.getByLabel(name, { exact: true })
const period = { from: '2026-04-01', through: '2027-03-31' }

async function register(store: Store) {
  const { cafe } = await prepareSites(store)
  await store.company.recordRegistration({
    id: randomUUID(), siteId: cafe.id, status: 'registered', gstin: '27ABCDE1234F1Z5', ...period,
  }, 'fixture-owner')
  return cafe.id
}

async function review(page: Page, source: string) {
  const facts = {
    'Authority': 'Practice only', 'Source reference': source, 'Jurisdiction': 'Domestic exercise',
    'Conditions': 'Test lines', 'Worked example': 'Check one line', 'Reviewer': 'Example owner',
  }
  for (const [name, value] of Object.entries(facts)) await field(page, name).fill(value)
  await button(page, 'Review rule').click()
  await expect(page.getByRole('main')).toContainText(source)
}

async function enterRule(page: Page, site: string) {
  await openWorkspace(page, 'Books')
  await button(page, 'GST & tax').click()
  await button(page, 'Add GST rule').click()
  await field(page, 'Operating site').selectOption(site)
  await field(page, 'Activity').selectOption('retail')
  await field(page, 'Transaction').selectOption('sale')
  await field(page, 'Item reference').fill('BREAD')
  await field(page, 'Supply type').selectOption('goods')
  await field(page, 'HSN code').fill('1905')
  await field(page, 'Tax treatment').selectOption('taxable')
  await field(page, 'GST rate (%)').fill('5')
  await field(page, 'Effective from').fill(period.from)
  await field(page, 'Effective through').fill(period.through)
  await review(page, 'Exercise one')
}

async function loseReply(page: Page) {
  await page.route('**/api/company/tax/rules', async route => {
    const response = await route.fetch()
    expect(response.status()).toBe(200)
    await route.abort('connectionreset')
  }, { times: 1 })
  await button(page, 'Confirm GST rule').click()
  await button(page, 'Retry approval').click()
  await expect(page.getByRole('article', { name: 'Rule #1' })).toContainText('5.00%')
}

async function sale(page: Page, day: string) {
  await askOwner(page, 'Check sale GST at CAF retail on ' + day + ' for BREAD ₹100 exclusive goods delivery 27')
  await field(page, 'Buyer registration').selectOption('registered')
  await field(page, 'Recipient state').selectOption('27')
  await field(page, 'Ship from').selectOption('27')
  await field(page, 'Reference').fill('S-1')
  await button(page, 'Explain tax').click()
}

async function replace(page: Page) {
  await askOwner(page, 'Replace GST rule #1 from 2026-07-01 at 8%')
  await expect(field(page, 'Source reference')).toHaveValue('')
  await expect(field(page, 'GST rate (%)')).toHaveValue('8.00')
  await review(page, 'Exercise two')
  await button(page, 'Confirm GST rule').press('Enter')
  await expect(page.getByRole('article', { name: 'Rule #1' })).toContainText('2026-06-30')
}

test('GST-001,007 an Owner can retry, replace a rule and reproduce the saved assessment', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await ownerPractice(page, async store => {
    const site = await register(store)
    await enterRule(page, site)
    expect((await store.tax.read()).revision).toBe(0)
    await loseReply(page)
    await sale(page, '2026-06-30')
    await expect(page.getByRole('main')).toContainText('₹105.00')
    await button(page, 'Save practice check').click()
    await expect(page.getByRole('heading', { name: 'Saved check #2' })).toBeVisible()
    await replace(page)
    await sale(page, '2026-07-01')
    await expect(page.getByRole('main')).toContainText('₹108.00')
    await button(page, 'Cancel').click()
    await askOwner(page, 'Explain GST check #2')
    await expect(page.getByRole('main')).toContainText('Exercise one')
    await expect(page.getByRole('main')).toContainText('₹105.00')
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
    expect((await store.tax.read()).revision).toBe(3)
    expect((await store.books.books()).entries).toEqual([])
  })
})

async function priceOrder(page: Page, site: string) {
  await expect(field(page, 'Item 1')).toHaveValue('Cappuccino')
  await expect(field(page, 'Amount 1 (₹)')).toHaveValue('120.00')
  await field(page, 'Site').selectOption(site)
  await field(page, 'Activity').selectOption('cafe')
  await field(page, 'Supply date').fill('2026-06-01')
  await field(page, 'Reference').fill('CART-1')
  await field(page, 'Buyer registration').selectOption('no-address')
  await field(page, 'Supply 1').selectOption('restaurant')
  await field(page, 'Pricing 1').selectOption('exclusive')
  await field(page, 'Place state 1').selectOption('27')
  await button(page, 'Explain tax').click()
}

test('GST-004,007 a counter request copies the order without repricing or charging it', async ({ page }) => {
  await ownerPractice(page, async store => {
    const site = await register(store)
    await button(page, 'Add Cappuccino').click()
    await askOwner(page, 'Add sale GST rule for Cappuccino at CAF cafe restaurant SAC 996331 5% from 2026-04-01 through 2027-03-31')
    await review(page, 'Training only')
    await button(page, 'Confirm GST rule').click()
    await expect(button(page, 'Use current order')).toBeVisible()
    await askOwner(page, 'Explain the tax on this order')
    await priceOrder(page, site)
    await expect(page.getByRole('main')).toContainText('₹126.00')
    await button(page, 'Edit').click()
    await field(page, 'Item 1').fill('No rule')
    await button(page, 'Explain tax').click()
    await expect(page.getByRole('alert')).toContainText('No matching')
    await button(page, 'Cancel').click()
    await button(page, 'Point of sale').click()
    const total = page.getByRole('complementary', { name: 'Current order' }).locator('.cart-total')
    await expect(total.getByText('Total', { exact: true })).toBeVisible()
    await expect(total.locator('strong')).toHaveText('₹120')
    expect((await store.tax.read()).checks).toHaveLength(0)
    expect((await store.today()).count).toBe(0)
  })
})
