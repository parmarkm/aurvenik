import { resolve } from 'node:path'
import fastifyStatic from '@fastify/static'
import { expect, test, type Page } from '@playwright/test'
import { openStore } from '../server/store'
import { button } from './batch-fixture'
import { buildSignedInApp } from './fixture-app'
import { ask } from './practice-day/setup'
import { openWorkspace } from './workspace'

const dialog = (page: Page) => page.getByRole('dialog')
const field = (page: Page, name: string) => dialog(page).getByLabel(name, { exact: true })
const click = (page: Page, name: string) => button(page, name).click({ timeout: 8000 })
const quantity = (page: Page) => field(page, 'Quantity 1')
const amount = (page: Page) => field(page, 'Amount before tax 1 (₹)')

async function addSupplier(page: Page) {
  await openWorkspace(page, 'Inventory management')
  await click(page, 'Suppliers')
  await click(page, 'Add supplier')
  await field(page, 'Supplier name').fill('City Mill')
  await field(page, 'Phone').fill('1234567890')
  await click(page, 'Review supplier')
  await click(page, 'Confirm supplier')
  await expect(dialog(page)).toBeHidden()
}

async function indentAndQuote(page: Page) {
  await addSupplier(page)
  await ask(page, 'Create indent for 2 kg of Wheat flour')
  await expect(quantity(page)).toHaveValue('2000')
  await click(page, 'Review indent')
  await click(page, 'Confirm indent')
  await click(page, 'Add quotation')
  await dialog(page).getByRole('combobox', { name: 'Supplier' }).selectOption({ label: 'City Mill' })
  await field(page, 'Quote reference').fill('CM-Q100')
  await field(page, 'Quote date').fill('2025-01-01')
  await amount(page).fill('200')
  await field(page, 'Tax 1 (₹)').fill('10')
  await click(page, 'Review quotation')
  await click(page, 'Confirm quotation')
  await click(page, 'Create PO')
  await click(page, 'Review purchase order')
  await click(page, 'Issue PO')
  await expect(dialog(page)).toContainText('PO-4')
}

async function partial(page: Page) {
  await click(page, 'Receive invoice')
  await expect(quantity(page)).toHaveValue('2000')
  await field(page, 'Invoice number').fill('CM-01')
  await field(page, 'Invoice date').fill('2025-01-02')
  await quantity(page).fill('750')
  await amount(page).fill('75')
  await field(page, 'Tax 1 (₹)').fill('3.75')
  await click(page, 'Review bill')
  await click(page, 'Post bill and receive stock')
  await click(page, 'Done')
  await ask(page, 'Show PO-4')
  await expect(dialog(page)).toContainText('1,250 g pending')
  await click(page, 'Close')
}

async function importBalance(page: Page) {
  await ask(page, 'Read invoice')
  await field(page, 'Document text').fill([
    'Supplier: City Mill', 'Invoice: CM-02', 'Date: 03/01/2025',
    'Wheat flour 1.25 kg Amount 150 Tax 7.50', 'Grand Total: 157.50',
  ].join('\n'))
  await expect(dialog(page)).toContainText('1 matched line')
  await click(page, 'Open editable draft')
  await dialog(page).getByRole('combobox', { name: 'Match purchase order' }).selectOption({ label: 'PO-4 · City Mill' })
  await expect(amount(page)).toHaveValue('150.00')
  await click(page, 'Review bill')
  await expect(button(page, 'Post bill and receive stock')).toBeDisabled()
  await page.getByRole('checkbox', { name: /verified the price/ }).check()
  await click(page, 'Post bill and receive stock')
  await click(page, 'Done')
}

async function prices(page: Page) {
  await ask(page, 'Show prices for Wheat flour')
  const table = page.getByRole('table', { name: 'Material prices by invoice' })
  await expect(table).toContainText('₹100')
  await expect(table).toContainText('₹120')
  await expect(page.getByText(/Daily price per kg/).first()).toBeVisible()
  await click(page, 'View invoice CM-02 from City Mill')
  await expect(dialog(page)).toContainText('PO price or tax variance verified')
  await click(page, 'Done')
  await ask(page, 'Show PO-4')
  await expect(dialog(page)).toContainText('CM-02')
  await expect(button(page, 'Receive invoice')).toHaveCount(0)
}

test('an indent, quote and PO leave stock unchanged until two confirmed deliveries post exactly once', async ({ page }) => {
  test.setTimeout(90_000)
  const store = await openStore()
  const app = buildSignedInApp(store, { baseUrl: 'http://127.0.0.1:1', model: 'default' })
  try {
    await app.register(fastifyStatic, { root: resolve('dist') })
    await page.goto(await app.listen({ host: '127.0.0.1', port: 0 }))
    await indentAndQuote(page)
    expect(await store.materials.totals()).toEqual([])
    await partial(page)
    expect(await store.materials.totals()).toMatchObject([{ quantity: 750 }])
    await page.setViewportSize({ width: 375, height: 812 })
    await importBalance(page)
    expect(await store.materials.totals()).toMatchObject([{ quantity: 2000 }])
    expect((await store.materialBills.read()).filter(row => row.varianceAccepted)).toHaveLength(1)
    await prices(page)
    expect(await dialog(page).evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true)
    expect(await store.materials.totals()).toMatchObject([{ quantity: 2000 }])
  } finally {
    await app.close()
    await store.close()
  }
})
