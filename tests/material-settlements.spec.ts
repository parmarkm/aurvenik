import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'
import fastifyStatic from '@fastify/static'
import { expect, test, type Page } from '@playwright/test'
import { buildApp } from '../server/app'
import { openStore } from '../server/store'
import { button } from './batch-fixture'
import { ask } from './practice-day/setup'
import { openWorkspace } from './workspace'

type Store = Awaited<ReturnType<typeof openStore>>
const clock = () => new Date('2026-12-18T11:00:00+05:30')
const dialog = (page: Page) => page.getByRole('dialog')
const field = (page: Page, label: string) => dialog(page).getByLabel(label, { exact: true })
const bill = (page: Page) => button(page, 'View bill CM-01 from City Mill')

async function setup(page: Page, store: Store, url: string) {
  await page.clock.setFixedTime(clock())
  await page.goto(url)
  const password = randomUUID()
  await page.getByLabel('Username', { exact: true }).fill('owner')
  await page.getByLabel('New password', { exact: true }).fill(password)
  await page.getByLabel('Confirm password', { exact: true }).fill(password)
  await button(page, 'Create owner account').click()
  await expect(button(page, 'Workspaces')).toBeVisible()
  await store.materialBills.receive({
    operationId: randomUUID(), supplier: 'City Mill', invoiceNumber: 'CM-01', invoiceDate: '2026-12-17',
    lines: [
      { code: 'ING-0001', quantity: 500, amount: 3000, tax: 0, lot: 'FLOUR' },
      { code: 'PKG-0001', quantity: 10, amount: 10000, tax: 500, lot: 'BAG' },
    ],
  }, 'owner')
}

async function pay(page: Page, store: Store) {
  await ask(page, 'Record payment for purchase bill CM-01 from City Mill amount ₹100 on 2026-12-18 reference BANK-01')
  await expect(field(page, 'Payment reference')).toHaveValue('BANK-01')
  await expect(field(page, 'Amount (₹)')).toHaveValue('100')
  await field(page, 'Amount (₹)').fill('120')
  await button(page, 'Review payment').click()
  await expect(dialog(page)).toContainText('Due after posting ₹15')
  expect(await store.materialSettlements.read()).toHaveLength(0)
  await button(page, 'Edit').click()
  await expect(field(page, 'Amount (₹)')).toHaveValue('120')
  await button(page, 'Review payment').click()
  await button(page, 'Confirm payment').click()
  await button(page, 'Done').click()
  await button(page, 'Open bills').click()
  await expect(bill(page)).toContainText('₹15 due')
}

async function credit(page: Page, store: Store) {
  await bill(page).click()
  await button(page, 'Add credit note').click()
  await field(page, 'Credit note number').fill('CN-01')
  await field(page, 'Amount (₹)').fill('4')
  await field(page, 'Reason').fill('Price correction')
  await button(page, 'Review credit note').click()
  await expect(dialog(page)).toContainText('Due after posting ₹11')
  await button(page, 'Confirm credit note').click()
  await button(page, 'Done').click()
  await expect(bill(page)).toContainText('₹11 due')
  expect((await store.inventory.read()).movements).toHaveLength(2)
}

async function returnUnits(page: Page, store: Store) {
  await ask(page, 'Return stock for purchase bill CM-01')
  await page.setViewportSize({ width: 375, height: 812 })
  await field(page, 'Credit note number').fill('CN-02')
  await dialog(page).getByRole('combobox', { name: 'Invoice line' }).selectOption({ index: 1 })
  await field(page, 'Quantity to return (units)').fill('2')
  await field(page, 'Reason').fill('Damaged bags')
  expect(await dialog(page).evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true)
  await button(page, 'Review supplier return').click()
  await expect(dialog(page)).toContainText('Supplier credit after posting ₹10')
  await expect(dialog(page)).toContainText('Lot BAG')
  expect(await store.materialSettlements.read()).toHaveLength(2)
}

async function retry(page: Page) {
  const posts: unknown[] = []
  await page.route('**/api/materials/settlements', async route => {
    if (route.request().method() !== 'PUT') return route.continue()
    posts.push(route.request().postDataJSON())
    if (posts.length > 1) return route.continue()
    expect((await route.fetch()).ok()).toBe(true)
    await route.abort()
  })
  await button(page, 'Confirm supplier return').click()
  await expect(button(page, 'Retry settlement')).toBeVisible()
  await page.reload()
  await openWorkspace(page, 'Inventory management')
  await button(page, 'Retry settlement').click()
  await button(page, 'Done').click()
  expect(posts).toHaveLength(2)
  expect(posts[1]).toEqual(posts[0])
}

async function checkRecords(page: Page, store: Store) {
  await ask(page, 'Show supplier balances')
  const supplier = button(page, 'Bills from City Mill')
  await expect(supplier).toContainText('₹10 credit')
  await supplier.click()
  await expect(bill(page)).toContainText('₹10 credit')
  await ask(page, 'Show purchase bills for CN-02')
  await bill(page).click()
  await dialog(page).getByRole('button', { name: /Supplier return · CN-02/ }).click()
  await page.evaluate(() => { window.print = () => { document.documentElement.dataset.printed = 'yes' } })
  await button(page, 'Print record').click()
  await expect(page.locator('html')).toHaveAttribute('data-printed', 'yes')
  await page.emulateMedia({ media: 'print' })
  const paper = page.locator('[data-print-invoice]')
  await expect(paper).toContainText('Lot BAG')
  await expect(paper).toContainText('₹21')
  await expect(paper).toContainText('Recorded by owner')
  await expect(button(page, 'Print record')).toBeHidden()
  expect((await store.inventory.read()).balances.find(row => row.name === 'Bread bag')).toMatchObject({
    received: 10, available: 8, returned: 2,
  })
  expect(await store.materialSettlements.read()).toHaveLength(3)
}

test('owner reviews AI and manual supplier entries, retries a lost return and prints its record once', async ({ page }) => {
  test.setTimeout(100_000)
  const store = await openStore(undefined, clock)
  const app = buildApp(store, { baseUrl: 'http://127.0.0.1:1', model: 'default' })
  try {
    await app.register(fastifyStatic, { root: resolve('dist') })
    await setup(page, store, await app.listen({ host: '127.0.0.1', port: 0 }))
    await pay(page, store)
    await credit(page, store)
    await returnUnits(page, store)
    await retry(page)
    await checkRecords(page, store)
  } finally {
    await page.close()
    await app.close()
    await store.close()
  }
})
