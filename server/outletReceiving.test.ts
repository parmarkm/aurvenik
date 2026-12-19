import { randomUUID, scryptSync } from 'node:crypto'
import { expect, onTestFinished, test } from 'vitest'
import { batchLocations } from '../shared/batches'
import type { StaffRole } from '../shared/staff'
import { buildApp } from './app'
import { receiveBreadIngredients } from '../tests/bakery-store'
import { openStore } from './store'

const day = '2026-12-14'
const password = randomUUID()
const salt = Buffer.alloc(16, 3)
const verifier = salt.toString('hex') + ':' + scryptSync(password, salt, 64).toString('hex')

async function fixture(role: StaffRole) {
  const store = await openStore(undefined, () => new Date(day + 'T05:00:00Z'))
  const app = buildApp(store, { baseUrl: 'http://127.0.0.1:1', model: 'default' })
  onTestFinished(async () => { await app.close(); await store.close() })
  await store.directory.seed([
    { username: 'owner', role: 'admin', verifier }, { username: 'outlet', role, verifier },
  ])
  const login = await app.inject({ method: 'POST', url: '/staff/sign-in', payload: { username: 'outlet', password } })
  expect(login.statusCode).toBe(200)
  const headers = { cookie: String(login.headers['set-cookie']).split(';')[0], 'x-aurvenik-session': login.json().context }
  return {
    store,
    put: (url: string, payload: object) => app.inject({ method: 'PUT', url, headers, payload }),
    ask: (prompt: string) => app.inject({ method: 'POST', url: '/api/assistant', headers, payload: { prompt } }),
  }
}

type Outlet = Awaited<ReturnType<typeof fixture>>

async function checkMaterials({ put, ask, store }: Outlet, role: StaffRole) {
  const input = { kind: 'ingredient', name: 'Wheat flour', quantity: 2000, operationId: randomUUID() }
  expect((await put('/api/materials/receipts', input)).statusCode).toBe(403)
  expect((await put('/api/materials/receipts', { ...input, kind: 'packaging', name: 'Bread bag' })).statusCode).toBe(403)
  expect((await put('/api/materials/bills', {
    operationId: randomUUID(), supplier: 'City Mill', invoiceNumber: 'CM-01', invoiceDate: day,
    lines: [{ code: 'ING-0001', quantity: 2000, amount: 10000, tax: 0 }],
  })).statusCode).toBe(403)
  for (const prompt of ['Receive 2 kg of Wheat flour', 'Receive 20 units of Bread bag', 'Read invoice']) {
    expect((await ask(prompt)).statusCode).toBe(403)
  }
  expect((await put('/api/purchases', {
    productId: 'ING-0001', operationId: randomUUID(), quantity: 2, menuRevision: 0,
    lot: 'A1', manufactured: day, expiry: '2026-12-21',
  })).statusCode).toBe(409)
  expect(await store.materials.totals()).toEqual([])
  expect(await store.materialBills.read()).toEqual([])
  expect((await store.batches.read()).plans).toEqual([])
  const { events } = await store.activity.read({ search: 'PUT /api/materials/receipts' })
  expect(events).toHaveLength(2)
  expect(events[0]).toMatchObject({ actor: 'outlet', action: 'Access denied', details: 'outlet (' + role + ') · PUT /api/materials/receipts' })
}

async function checkProducts({ put, ask, store }: Outlet) {
  await receiveBreadIngredients(store)
  const { number } = await store.batches.save({
    productId: 'bread', operationId: randomUUID(), menuRevision: 0, recipeRevision: 1,
    quantity: 10, manufactured: day, days: 7,
  })
  await store.batches.complete(number, 10)
  const url = '/api/batches/' + number + '/receipts'
  const input = { quantity: 7, operationId: randomUUID(), dispatchId: randomUUID() }
  expect((await put(url, input)).statusCode).toBe(409)
  await store.batches.dispatch(number, { operationId: input.dispatchId, quantity: 7 }, 'baker')
  expect((await ask('Receive 7 units from batch ' + number)).json()).toEqual({ task: 'batch' })
  expect((await store.stock.read()).bread.outlet).toBe(0)
  const accepted = await put(url, input)
  expect(accepted.statusCode).toBe(200)
  expect((await put(url, input)).json()).toEqual(accepted.json())
  const [batch] = (await store.batches.read()).plans
  expect(batchLocations(batch)).toEqual({ bakery: 3, transit: 0, received: 7 })
  expect((await store.stock.read()).bread.outlet).toBe(7)
  const { events } = await store.activity.read({ search: input.operationId })
  expect(events).toMatchObject([{ actor: 'outlet', action: 'Received at outlet' }])
}

test.each(['cafe', 'cashier', 'receiving-helper'] as const)(
  '%s can receive a dispatched product once, but cannot post ingredients, packaging or supplier invoices',
  async role => {
    const outlet = await fixture(role)
    await checkMaterials(outlet, role)
    await checkProducts(outlet)
  }, 30_000,
)
