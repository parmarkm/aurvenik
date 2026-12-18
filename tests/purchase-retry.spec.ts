import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'
import fastifyStatic from '@fastify/static'
import { expect, test, type Page } from '@playwright/test'
import type { BillInput } from '../shared/materialBills'
import { openStore } from '../server/store'
import { button } from './batch-fixture'
import { buildSignedInApp } from './fixture-app'
import { openWorkspace } from './workspace'

async function issuePO(store: Awaited<ReturnType<typeof openStore>>) {
  const supplier = 'Valley Foods'
  await store.procurement.save({ action: 'supplier', supplier, operationId: randomUUID(), active: true }, 'owner')
  return store.procurement.save({
    action: 'order', supplier, operationId: randomUUID(), lines: [{ code: 'ING-0001', quantity: 1000, amount: 5000, tax: 0 }],
  }, 'owner')
}

async function interruptPosting(page: Page) {
  const commands: BillInput[] = []
  await page.route('**/api/materials/bills', async route => {
    commands.push(route.request().postDataJSON())
    if (commands.length === 1) {
      expect((await route.fetch()).ok()).toBe(true)
      return route.abort()
    }
    return route.continue()
  })
  await button(page, 'Post bill and receive stock').click()
  await button(page, 'Retry bill').click()
  await expect(button(page, 'Done')).toBeVisible()
  expect(commands).toHaveLength(2)
  expect(commands[0].varianceAccepted).toBe(true)
  expect(commands[1]).toEqual(commands[0])
}

async function reviewDifferentPrice(page: Page, id: string) {
  await openWorkspace(page, 'Inventory management')
  await button(page, 'Purchase bills').click()
  await button(page, 'New purchase bill').click()
  await page.getByRole('combobox', { name: 'Match purchase order' }).selectOption(id)
  await page.getByLabel('Invoice number').fill('VF-1')
  await page.getByLabel('Amount before tax 1 (₹)').fill('60')
  await button(page, 'Review bill').click()
  await page.getByRole('checkbox', { name: /verified the price/ }).check()
}

test('retrying an invoice before reload retains the original acknowledgement and links back to the PO', async ({ page }) => {
  test.setTimeout(60_000)
  const store = await openStore()
  const app = buildSignedInApp(store)
  try {
    const order = await issuePO(store)
    await app.register(fastifyStatic, { root: resolve('dist') })
    await page.goto(await app.listen({ host: '127.0.0.1', port: 0 }))
    await reviewDifferentPrice(page, order.operationId)
    await interruptPosting(page)
    await button(page, 'View purchase order PO-' + order.number).click()
    await expect(page.getByRole('dialog')).toContainText('Invoice VF-1')
    expect(await store.materials.totals()).toMatchObject([{ quantity: 1000 }])
    expect(await store.materialBills.read()).toHaveLength(1)
  } finally {
    await app.close()
    await store.close()
  }
})
