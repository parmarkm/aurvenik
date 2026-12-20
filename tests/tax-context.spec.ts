import { randomUUID } from 'node:crypto'
import type { openStore } from '../server/store'
import { button } from './batch-fixture'
import { expect, test, type Page } from '@playwright/test'
import { askOwner, ownerPractice } from './company-fixture'
import { prepareSites } from './sites-fixture'

const field = (page: Page, name: string) => page.getByLabel(name, { exact: true })

test('GST-005 switching transactions clears old invoice components and inclusive prices', async ({ page }) => {
  await ownerPractice(page, async store => {
    const { bakery } = await prepareSites(store)
    await askOwner(page, 'Check purchase GST at BAK bakery on 2026-05-01 for ING-0001 ₹1000 exclusive goods delivery 27')
    await field(page, 'Reference').fill('INPUT-1')
    await field(page, 'Supplier').fill('Mill')
    await field(page, 'IGST 1 (₹)').fill('50')
    const transaction = field(page, 'Transaction')
    await transaction.selectOption('sale')
    await expect(field(page, 'Customer')).toHaveValue('')
    await field(page, 'Amount 1 (₹)').fill('105')
    await field(page, 'Discount 1 (₹)').fill('5')
    await field(page, 'Pricing 1').selectOption('inclusive')
    await transaction.selectOption('transfer')
    await expect(field(page, 'Amount 1 (₹)')).toHaveValue('')
    await expect(field(page, 'Site')).toHaveValue(bakery.id)
    await expect(field(page, 'Reference')).toHaveValue('')
    await transaction.selectOption('purchase')
    await expect(field(page, 'Supplier')).toHaveValue('')
    await expect(field(page, 'IGST 1 (₹)')).toHaveValue('')
    await expect(field(page, 'Pricing 1')).toHaveValue('')
    expect((await store.tax.read()).checks).toEqual([])
  })
})

async function mixedRules(store: Awaited<ReturnType<typeof openStore>>) {
  const { cafe, company } = await prepareSites(store)
  const actor = 'fixture-owner'
  const period = { from: '2026-04-01', through: '2027-03-31' }
  await store.company.recordRegistration({
    id: randomUUID(), siteId: cafe.id, status: 'registered', gstin: '27ABCDE1234F1Z5', ...period,
  }, actor)
  const cases = [
    { activity: 'cafe', item: 'Coffee', supply: 'restaurant', code: '996331', gstBps: 1000 },
    { activity: 'retail', item: 'BREAD', supply: 'goods', code: '1905', gstBps: 500 },
  ] as const
  for (const [revision, facts] of cases.entries()) {
    await store.tax.saveRule({
      id: randomUUID(), revision, companyId: company.id, rule: {
        ...period, ...facts, siteId: cafe.id, flow: 'sale', treatment: 'taxable', cessBps: 0, reverse: false,
        authority: 'Practice', source: 'Training', jurisdiction: 'India', conditions: 'Sample',
        example: 'Example prices', reviewer: 'Practice reviewer',
      },
    }, actor)
  }
}

async function mixedDraft(page: Page) {
  await askOwner(page, 'Check sale GST at CAF cafe on 2026-05-01 for Coffee ₹100 exclusive restaurant performance 27' +
    ' + BREAD ₹105 inclusive goods delivery 27 activity retail')
  await expect(field(page, 'Activity 2')).toHaveValue('retail')
  await field(page, 'Reference').fill('MIX-1')
  await field(page, 'Buyer registration').selectOption('registered')
  await field(page, 'Recipient state').selectOption('27')
  await field(page, 'Ship from').selectOption('27')
  await field(page, 'Activity 2').selectOption('default')
  await button(page, 'Explain tax').click()
  await expect(page.getByRole('alert')).toContainText('Line 2')
  await field(page, 'Activity 2').selectOption('retail')
  await button(page, 'Explain tax').click()
}

test('GST-004,007 one order uses two site activities and refreshing it never replays a draft', async ({ page }) => {
  await ownerPractice(page, async store => {
    await mixedRules(store)
    await mixedDraft(page)
    await expect(page.getByRole('article', { name: 'Tax line 1' })).toContainText('Café service')
    await expect(page.getByRole('article', { name: 'Tax line 2' })).toContainText('Retail')
    await expect(page.getByRole('region', { name: 'Tax breakdown' })).toContainText('₹215.00')
    await button(page, 'Edit').click()
    await expect(field(page, 'Activity 2')).toHaveValue('retail')
    await button(page, 'Explain tax').click()
    await button(page, 'Save practice check').click()
    await button(page, 'Refresh GST').click()
    await expect(page.getByRole('heading', { name: 'Saved check #3' })).toBeVisible()
    await button(page, 'Check history').click()
    await button(page, 'Refresh GST').click()
    await expect(button(page, 'Explain check #3')).toBeVisible()
    expect((await store.tax.read()).checks).toHaveLength(1)
  })
})

async function manualOrder(page: Page, site: string) {
  await button(page, 'Check tax').click()
  await field(page, 'Site').selectOption(site)
  await field(page, 'Activity').selectOption('cafe')
  await field(page, 'Supply date').fill('2026-05-01')
  await field(page, 'Reference').fill('MIX-1')
  await field(page, 'Buyer registration').selectOption('registered')
  await field(page, 'Recipient state').selectOption('27')
  await field(page, 'Item 1').fill('Coffee')
  await field(page, 'Amount 1 (₹)').fill('100')
  await field(page, 'Supply 1').selectOption('restaurant')
  await field(page, 'Pricing 1').selectOption('exclusive')
  await field(page, 'Place state 1').selectOption('27')
  await button(page, 'Add line').click()
  await field(page, 'Item 2').fill('BREAD')
  await field(page, 'Activity 2').selectOption('retail')
  await field(page, 'Amount 2 (₹)').fill('105')
  await field(page, 'Supply 2').selectOption('goods')
  await field(page, 'Pricing 2').selectOption('inclusive')
  await field(page, 'Place basis 2').selectOption('delivery')
  await field(page, 'Place state 2').selectOption('27')
  await field(page, 'Ship from').selectOption('27')
  await button(page, 'Explain tax').click()
}

test('GST-007 the same manual sale and local prompt explain identical figures with the provider unavailable', async ({ page }) => {
  await ownerPractice(page, async store => {
    await mixedRules(store)
    const initial = await store.tax.read()
    await mixedDraft(page)
    await expect(button(page, 'Save practice check')).toBeVisible()
    const explanation = await page.getByRole('main').textContent()
    await button(page, 'Cancel').click()
    await manualOrder(page, initial.rules[0].rule.siteId)
    await expect(button(page, 'Save practice check')).toBeVisible()
    expect(await page.getByRole('main').textContent()).toBe(explanation)
    await button(page, 'Cancel').click()
    expect(await store.tax.read()).toEqual(initial)
  })
})
