import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'
import fastifyStatic from '@fastify/static'
import { expect, test, type Page } from '@playwright/test'
import { buildSignedInApp as buildApp } from './fixture-app'
import { openStore } from '../server/store'
import { button } from './batch-fixture'
import { dispatch } from './practice-day/handoff'
import { ask } from './practice-day/setup'
import { openWorkspace } from './workspace'

type Store = Awaited<ReturnType<typeof openStore>>
const day = '2026-12-18'

async function receiveBill(store: Store) {
  const catalog = await store.materialCatalog.read()
  const extras = ['Water', 'Salt', 'Sourdough starter'].map(name => ({
    code: catalog.find(item => item.name === name)!.code, quantity: 1000, amount: 6000, tax: 0,
  }))
  return store.materialBills.receive({
    operationId: randomUUID(), supplier: 'City Mill', invoiceNumber: 'CM-91', invoiceDate: day,
    lines: [
      { code: 'ING-0001', quantity: 650, amount: 6500, tax: 0, lot: 'MILL-02', expiry: '2027-01-12' },
      { code: 'ING-0001', quantity: 200, amount: 2000, tax: 0, lot: 'MILL-01', expiry: '2026-12-22' },
      { code: 'PKG-0001', quantity: 15, amount: 1500, tax: 0, lot: 'BAGS-04' },
      ...extras,
    ],
  }, 'chef')
}

async function plan(store: Store) {
  const bread = { menuRevision: 0, productId: 'bread' }
  await store.recipes.save({ ...bread, operationId: randomUUID(), revision: 1, change: { action: 'yield', units: 10 } })
  await store.recipes.save({ ...bread, operationId: randomUUID(), revision: 2, change: {
    action: 'packaging', packaging: [{ name: 'Bread bag', units: 1 }],
  } })
  await store.batches.save({
    ...bread, operationId: randomUUID(), recipeRevision: 3, quantity: 10, manufactured: day, days: 7,
  })
}

async function produceAndTransfer(page: Page) {
  await ask(page, 'Start batch #1, ready 2026-12-18 16:30 IST')
  await button(page, 'Start production').click()
  await expect(page.getByLabel('Actual units produced')).toHaveValue('10')
  await dispatch(page)
  await ask(page, 'Receive 7 units from batch 1')
  await button(page, 'Confirm outlet receipt').click()
  await expect(page.getByRole('dialog')).toContainText('7 available to sell at outlet')
  await button(page, 'Done').click()
  await button(page, 'Point of sale').click()
}

async function sellTwo(page: Page) {
  const scan = page.getByLabel('Search menu')
  for (const count of [1, 2]) {
    await scan.fill('P000001')
    await scan.press('Enter')
    await expect(page.getByRole('complementary')).toContainText('P000001 × ' + count)
  }
  await button(page, 'Charge').click()
  await button(page, 'Confirm cash').click()
  await expect(page.getByRole('dialog')).toContainText('Payment complete')
  await button(page, 'New order').click()
  await expect(button(page, 'Add Sourdough Loaf')).toContainText('8 available · 5 outlet · 3 bakery')
}

async function checkTrace(page: Page, usage: string) {
  const trace = page.getByRole('region', { name: 'Material trace' })
  await expect(trace.getByText(usage, { exact: true })).toBeVisible()
  await trace.getByText('Batch #1 · Sourdough Loaf').click()
  const counts = { Produced: 10, Dispatched: 7, Received: 7, Bakery: 3, Outlet: 5, Sold: 2, Reserved: 0 }
  for (const [label, quantity] of Object.entries(counts)) {
    const row = trace.locator('dl > div').filter({ has: page.getByText(label, { exact: true }) })
    await expect(row.locator('dd')).toHaveText(String(quantity))
  }
}

async function viewLedger(page: Page) {
  await ask(page, 'Show material ING-0001')
  await expect(page.getByRole('heading', { level: 2, name: 'Wheat flour', exact: true })).toBeVisible()
  for (const text of ['City Mill', 'CM-91', 'MILL-01', 'MILL-02', '500 g for 10 units']) {
    await expect(page.getByText(text).filter({ visible: true }).first()).toBeVisible()
  }
  await checkTrace(page, '500 g used')
  await page.reload()
  await openWorkspace(page, 'Inventory management')
  await expect(button(page, 'View Bread bag PKG-0001')).toBeVisible()
  await page.getByLabel('Search materials').fill('PKG-0001')
  await button(page, 'View Bread bag PKG-0001').click()
  await expect(page.getByText('1 unit per finished item')).toBeVisible()
  await checkTrace(page, '10 units used')
}

async function checkPicks(store: Store, bill: Awaited<ReturnType<typeof receiveBill>>) {
  const [later, earlier, bags] = bill.lines
  const { balances, movements, lots } = await store.inventory.read()
  const used = movements.filter(row => row.type === 'use')
  expect(used).toHaveLength(5)
  expect(used.find(row => row.name === 'Wheat flour')).toMatchObject({
    batch: 1, quantity: -500,
    picks: [{ receiptId: earlier.receiptId, quantity: 200 }, { receiptId: later.receiptId, quantity: 300 }],
  })
  expect(used.find(row => row.name === 'Bread bag')).toMatchObject({
    batch: 1, quantity: -10, picks: [{ receiptId: bags.receiptId, quantity: 10 }],
  })
  expect(lots?.find(row => row.receiptId === earlier.receiptId)?.remaining).toBe(0)
  expect(lots?.find(row => row.receiptId === later.receiptId)?.remaining).toBe(350)
  expect(balances.find(row => row.name === 'Wheat flour')).toMatchObject({ received: 850, used: 500, onHand: 350 })
  expect(balances.find(row => row.name === 'Bread bag')).toMatchObject({ received: 15, used: 10, onHand: 5 })
}

test('a supplier bill follows flour and bags through production, transfer and sale in both material views', async ({ page }) => {
  test.setTimeout(90_000)
  const store = await openStore(undefined, () => new Date(day + 'T11:00:00+05:30'))
  const app = buildApp(store, { baseUrl: 'http://127.0.0.1:1', model: 'default' })
  try {
    const bill = await receiveBill(store)
    await plan(store)
    await app.register(fastifyStatic, { root: resolve('dist') })
    await page.goto(await app.listen({ host: '127.0.0.1', port: 0 }))
    await produceAndTransfer(page)
    await sellTwo(page)
    await viewLedger(page)
    await checkPicks(store, bill)
  } finally {
    await page.close()
    await app.close()
    await store.close()
  }
})
