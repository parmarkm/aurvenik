import { resolve } from 'node:path'
import fastifyStatic from '@fastify/static'
import { expect, test, type Page } from '@playwright/test'
import { buildSignedInApp as buildApp } from './fixture-app'
import { openStore } from '../server/store'
import { button } from './batch-fixture'
import { ask } from './practice-day/setup'
import { openWorkspace } from './workspace'

type Store = Awaited<ReturnType<typeof openStore>>
const dialog = (page: Page) => page.getByRole('dialog')
const field = (page: Page, label: string) => dialog(page).getByLabel(label, { exact: true })

async function enter(page: Page) {
  await openWorkspace(page, 'Inventory management')
  await button(page, 'Purchase bills').click()
  await button(page, 'New purchase bill').click()
  await field(page, 'Supplier').fill('City Mill')
  await field(page, 'Invoice number').fill('CM-01')
  await field(page, 'Invoice date').fill('2026-12-17')
  await field(page, 'Material 1').fill('ING-0001')
  await field(page, 'Unit 1').selectOption('kg')
  await field(page, 'Quantity 1').fill('2.015')
  await field(page, 'Amount before tax 1 (₹)').fill('200.50')
  await field(page, 'Tax 1 (₹)').fill('10.25')
  await field(page, 'Lot 1').fill('MILL-09')
  await field(page, 'Expiry 1').fill('2027-02-01')
  await button(page, 'Add line').click()
  await field(page, 'Material 2').fill('PKG-0001')
  await field(page, 'Unit 2').selectOption('packs')
  await field(page, 'Quantity 2').fill('2')
  await field(page, 'Pack size 2').fill('25')
  await field(page, 'Amount before tax 2 (₹)').fill('100')
}

async function review(page: Page, store: Store) {
  await page.setViewportSize({ width: 375, height: 812 })
  expect(await dialog(page).evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true)
  await button(page, 'Review bill').click()
  await expect(dialog(page)).toContainText('Wheat flour')
  await expect(dialog(page)).toContainText('Bread bag')
  await expect(dialog(page)).toContainText('2,015 g')
  await expect(dialog(page)).toContainText('50 units')
  await expect(dialog(page)).toContainText('₹310.75')
  expect(await dialog(page).evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true)
  expect(await store.materialBills.read()).toHaveLength(0)
  expect((await store.inventory.read()).movements).toHaveLength(0)
}

async function retry(page: Page) {
  const posts: unknown[] = []
  await page.route('**/api/materials/bills', async route => {
    if (route.request().method() !== 'PUT') return route.continue()
    posts.push(route.request().postDataJSON())
    if (posts.length > 1) return route.continue()
    expect((await route.fetch()).ok()).toBe(true)
    await route.abort()
  })
  await button(page, 'Post bill and receive stock').click()
  await expect(button(page, 'Retry bill')).toBeVisible()
  await page.reload()
  await openWorkspace(page, 'Inventory management')
  await button(page, 'Retry bill').click()
  await expect(button(page, 'Print bill')).toBeVisible()
  expect(posts).toHaveLength(2)
  expect(posts[1]).toEqual(posts[0])
  await button(page, 'Done').click()
}

async function findAndPrint(page: Page) {
  await ask(page, 'Show purchase bills')
  const search = page.getByLabel('Search purchase bills')
  const bill = button(page, 'View bill CM-01 from City Mill')
  await search.fill('another lot')
  await expect(bill).toHaveCount(0)
  await search.fill('MILL-09')
  await expect(bill).toBeVisible()
  await bill.click()
  await expect(dialog(page)).toContainText('₹310.75')
  await button(page, 'Done').click()
  await page.setViewportSize({ width: 1280, height: 900 })
  await ask(page, 'Print purchase bill CM-01')
  const paper = page.locator('[data-print-invoice]')
  await expect(paper).toContainText('CM-01')
  await expect(page.locator('html')).not.toHaveAttribute('data-prints')
  await button(page, 'Print bill').click()
  await expect(page.locator('html')).toHaveAttribute('data-prints', '1')
  await page.emulateMedia({ media: 'print' })
  await expect(paper).toContainText('MILL-09')
  await expect(paper).toBeVisible()
  await expect(button(page, 'Print bill')).toBeHidden()
}

async function checkStock(store: Store) {
  expect(await store.materialBills.read()).toMatchObject([{
    supplier: 'City Mill', invoiceNumber: 'CM-01', subtotal: 30050, tax: 1025, total: 31075,
    lines: [{ code: 'ING-0001', quantity: 2015, lot: 'MILL-09' }, { code: 'PKG-0001', quantity: 50 }],
  }])
  const { balances, movements } = await store.inventory.read()
  expect(movements).toHaveLength(2)
  expect(balances.find(row => row.name === 'Wheat flour')).toMatchObject({ received: 2015, available: 2015 })
  expect(balances.find(row => row.name === 'Bread bag')).toMatchObject({ received: 50, available: 50 })
}

test('a two-line bill survives an interrupted post and prints without adding stock again', async ({ page }) => {
  test.setTimeout(100_000)
  const store = await openStore(undefined, () => new Date('2026-12-18T11:00:00+05:30'))
  const app = buildApp(store, { baseUrl: 'http://127.0.0.1:1', model: 'default' })
  try {
    await app.register(fastifyStatic, { root: resolve('dist') })
    await page.addInitScript(() => {
      let calls = 0
      window.print = () => { document.documentElement.dataset.prints = String(++calls) }
    })
    await page.goto(await app.listen({ host: '127.0.0.1', port: 0 }))
    await enter(page)
    await review(page, store)
    await retry(page)
    await findAndPrint(page)
    await checkStock(store)
  } finally {
    await page.close()
    await app.close()
    await store.close()
  }
})
