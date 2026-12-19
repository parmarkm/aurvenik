import { resolve } from 'node:path'
import fastifyStatic from '@fastify/static'
import { buildSignedInApp as buildApp } from './fixture-app'
import { openStore } from '../server/store'
import { randomUUID } from 'node:crypto'
import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import type { BatchBook, BatchPlan } from '../shared/batches'
import type { MenuData } from '../shared/products'
import { planCode } from '../shared/planCode'

async function put<T>(api: APIRequestContext, path: string, data: unknown): Promise<T> {
  const response = await api.put(path, { data })
  expect(response.ok(), await response.text()).toBe(true)
  return response.json()
}

async function stockItem(api: APIRequestContext) {
  const name = 'Trial pastry ' + randomUUID().slice(0, 6)
  const menu: MenuData = await (await api.get('/api/menu')).json()
  const updated = await put<MenuData>(api, '/api/menu', {
    operationId: randomUUID(), revision: menu.revision,
    product: { name, category: 'Bakery', barcode: '00340123', stockMode: 'batch', price: 9000, active: true },
  })
  const productId = updated.products.find(item => item.name === name)!.id
  await put(api, '/api/recipes', {
    productId, operationId: randomUUID(), menuRevision: updated.revision, revision: 0,
    change: { action: 'create', yieldUnits: 10, ingredients: [{ name: 'Flour', grams: 100 }] },
  })
  await put(api, '/api/materials/receipts', {
    operationId: randomUUID(), kind: 'ingredient', name: 'Flour', quantity: 100,
  })
  const { today }: BatchBook = await (await api.get('/api/batches')).json()
  const batch = await put<BatchPlan>(api, '/api/batches', {
    productId, operationId: randomUUID(), quantity: 10, days: 7, manufactured: today,
    menuRevision: updated.revision, recipeRevision: 1,
  })
  const path = '/api/batches/' + batch.number
  await put(api, path + '/output', { quantity: 10 })
  for (const action of ['dispatches', 'receipts']) await put(api, path + '/' + action, { operationId: randomUUID(), quantity: 1 })
  return { name, batch, productId }
}

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

async function clear(page: Page) {
  await button(page, 'Clear').click()
  await button(page, 'Clear order').click()
  await expect(page.getByText('Your order is empty')).toBeVisible()
}

test('two counters compete for one piece, release it and bill the scanned batch', async ({ page, context, playwright }) => {
  test.setTimeout(60000)
  const store = await openStore()
  const app = buildApp(store)
  await app.register(fastifyStatic, { root: resolve('dist') })
  const baseURL = await app.listen({ host: '127.0.0.1', port: 0 })
  const api = await playwright.request.newContext({ baseURL })
  try { await compete(page, await context.newPage(), api, baseURL) }
  finally { await api.dispose(); await app.close(); await store.close() }
})

async function compete(page: Page, second: Page, api: APIRequestContext, baseURL: string) {
  const { name, batch, productId } = await stockItem(api)
  await Promise.all([page.goto(baseURL), second.goto(baseURL)])
  const add = 'Add ' + name
  for (const tab of [page, second]) await expect(button(tab, add)).toContainText('10 available · 1 outlet · 9 bakery')
  await Promise.all([button(page, add).click(), button(second, add).click()])
  await expect.poll(async () => Promise.all([page, second].map(tab => button(tab, 'Clear').isEnabled())).then(flags => flags.filter(Boolean).length)).toBe(1)
  const firstGotIt = await button(page, 'Clear').isEnabled().catch(() => false)
  const winner = firstGotIt ? page : second
  const other = firstGotIt ? second : page
  await expect(other.getByRole('alert')).toContainText('fewer unreserved units')
  await clear(winner)
  const scan = other.getByLabel('Search menu')
  await scan.fill(planCode(batch.number))
  await scan.press('Enter')
  await button(other, 'Charge').click()
  await button(other, 'Confirm cash').click()
  await expect(other.getByRole('dialog')).toContainText('Payment complete')
  const current: MenuData = await (await api.get('/api/menu')).json()
  expect(current.stock?.[productId]).toMatchObject({ bakery: 9, outlet: 0 })
}
