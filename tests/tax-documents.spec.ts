import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import type { openStore } from '../server/store'
import { button } from './batch-fixture'
import { askOwner, ownerPractice } from './company-fixture'
import { prepareSites } from './sites-fixture'
import { openWorkspace } from './workspace'

type Store = Awaited<ReturnType<typeof openStore>>
const actor = 'fixture-owner'
const period = { from: '2026-04-01', through: '2027-03-31' }
const field = (page: Page, name: string) => page.getByLabel(name, { exact: true })

async function register(store: Store, siteId: string, state = '27') {
  await store.company.recordRegistration({
    id: randomUUID(), siteId, status: 'registered', gstin: state + 'ABCDE1234F1Z5', ...period,
  }, actor)
}

async function seed(store: Store, flow: 'purchase' | 'transfer') {
  const { company, bakery, cafe } = await prepareSites(store)
  await register(store, bakery.id)
  await store.tax.saveRule({
    id: randomUUID(), revision: 0, companyId: company.id, rule: {
      siteId: bakery.id, activity: 'bakery', flow, item: flow === 'purchase' ? 'ING-0001' : 'BREAD',
      supply: 'goods', code: flow === 'purchase' ? '1101' : '1905', treatment: 'taxable',
      ...period, gstBps: 500, cessBps: 0, reverse: false,
      authority: 'Practice', source: 'Example only', jurisdiction: 'India', conditions: 'Goods',
      reviewer: 'Practice reviewer', example: 'Five rupees on one hundred rupees',
    },
  }, actor)
  return { companyId: company.id, origin: bakery.id, outlet: cafe.id }
}

async function enterPurchase(page: Page) {
  await askOwner(page, 'Check purchase GST at BAK bakery on 2026-05-01 for ING-0001 ₹1000 exclusive goods delivery 27')
  await expect(field(page, 'Transaction')).toHaveValue('purchase')
  await expect(field(page, 'Item 1')).toHaveValue('ING-0001')
  await expect(field(page, 'Amount 1 (₹)')).toHaveValue('1000.00')
  await field(page, 'Reference').fill('INPUT-1')
  await field(page, 'Supplier').fill('Sample Mill')
  await field(page, 'Supplier state').selectOption('29')
  await field(page, 'Ship from').selectOption('29')
  for (const component of ['CGST', 'SGST', 'UTGST', 'Cess']) {
    await field(page, component + ' 1 (₹)').fill('0')
  }
  await field(page, 'IGST 1 (₹)').fill('49.99')
  await button(page, 'Explain tax').click()
  await expect(page.getByRole('alert')).toContainText(/supplier IGST differs/i)
  await expect(button(page, 'Save practice check')).toHaveCount(0)
}

async function saveExplanation(page: Page, store: Store, evidence: string) {
  await button(page, 'Explain tax').press('Enter')
  await expect(page.getByRole('main')).toContainText(evidence)
  expect((await store.tax.read()).checks).toHaveLength(0)
  await button(page, 'Save practice check').click()
  await expect(button(page, 'Save practice check')).toBeHidden()
  await expect(page.getByRole('heading', { name: 'Tax breakdown' })).toBeVisible()
  const { checks } = await store.tax.read()
  expect(checks).toHaveLength(1)
  return checks[0]
}

test('GST-005 a purchase prompt rejects a tax mismatch then saves a corrected supplier assessment only', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 810 })
  await ownerPractice(page, async store => {
    await seed(store, 'purchase')
    const bills = await store.materialBills.read()
    await enterPurchase(page)
    await field(page, 'IGST 1 (₹)').fill('50')
    const saved = await saveExplanation(page, store, 'No credit is claimed')
    expect(saved).toMatchObject({
      actor, document: { reference: 'INPUT-1', counterparty: 'Sample Mill', lines: [{ actual: { igst: 5000 } }] },
      result: { totals: { base: 100000, payable: 105000, tax: { igst: 5000 } } },
    })
    await page.reload()
    await askOwner(page, 'Explain GST check #' + saved.revision)
    await expect(page.getByRole('heading', { name: 'Tax breakdown' })).toBeVisible()
    const result = page.getByRole('region', { name: 'Tax breakdown' })
    await expect(result).toContainText('INPUT-1')
    await expect(result).toContainText('₹1,050.00')
    await expect(page.getByRole('article', { name: 'Tax line 1' })).toContainText('Matched supplier components')
    expect((await store.tax.read()).checks).toEqual([saved])
    expect(await store.materialBills.read()).toEqual(bills)
    expect((await store.books.books()).entries).toEqual([])
  })
})

async function describeTransfer(page: Page, value: string) {
  await field(page, 'Activity').selectOption('bakery')
  await field(page, 'Item 1').fill('BREAD')
  await field(page, 'Amount 1 (₹)').fill(value)
  await field(page, 'Reference').fill('MOVE-1')
}

test('GST-005 an ordinary transfer under one registration keeps the movement evidence and no invented tax', async ({ page }) => {
  await ownerPractice(page, async store => {
    const { outlet } = await seed(store, 'transfer')
    await register(store, outlet)
    await askOwner(page, 'Check transfer GST from BAK to CAF on 2026-05-01')
    await expect(field(page, 'Destination site')).toHaveValue(outlet)
    await describeTransfer(page, '0')
    const batches = await store.batches.read()
    const record = await saveExplanation(page, store, 'Same GSTIN')
    expect(record.result).toMatchObject({ movement: true, lines: [] })
    expect(record.result.totals).toBeUndefined()
    await button(page, 'Check history').click()
    await button(page, 'Explain check #' + record.revision).click()
    await expect(page.getByRole('main')).toContainText('Same GSTIN')
    expect((await store.tax.read()).checks).toEqual([record])
    expect(await store.batches.read()).toEqual(batches)
  })
})

async function startTransfer(page: Page, origin: string, destination: string) {
  await openWorkspace(page, 'Books')
  await button(page, 'GST & tax').click()
  await button(page, 'Check tax').click()
  await field(page, 'Transaction').selectOption('transfer')
  await field(page, 'Site').selectOption(origin)
  await field(page, 'Supply date').fill('2026-05-01')
  await field(page, 'Destination site').selectOption(destination)
  await describeTransfer(page, '100')
  await button(page, 'Explain tax').click()
  await expect(page.getByRole('alert')).toContainText(/valuation basis/i)
  await expect(button(page, 'Save practice check')).toHaveCount(0)
}

test('GST-005 a distinct registration transfer requires valuation before the interstate assessment', async ({ page }) => {
  await ownerPractice(page, async store => {
    const { companyId, origin } = await seed(store, 'transfer')
    const destination = await store.company.addSite({
      companyId, id: randomUUID(), code: 'BLR', location: 'Bengaluru', stateCode: '29', activities: ['retail'],
    }, actor)
    await register(store, destination.id, '29')
    await startTransfer(page, origin, destination.id)
    await field(page, 'Valuation basis').fill('Reviewed open market value')
    const saved = await saveExplanation(page, store, 'Distinct GSTINs')
    await expect(page.getByRole('article', { name: 'Tax line 1' })).toContainText('Interstate · IGST')
    expect(saved.result).toMatchObject({ movement: false, totals: { payable: 10500, tax: { igst: 500 } } })
    expect((await store.today()).count).toBe(0)
  })
})
