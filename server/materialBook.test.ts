import { randomUUID, scryptSync } from 'node:crypto'
import { expect, onTestFinished, test, vi } from 'vitest'
import { buildApp } from './app'
import { openStore } from './store'

async function fixture() {
  const password = randomUUID()
  const salt = Buffer.alloc(16, 7)
  const verifier = salt.toString('hex') + ':' + scryptSync(password, salt, 64).toString('hex')
  const store = await openStore(undefined, () => new Date('2026-12-10T10:00:00Z'))
  const app = buildApp(store, { baseUrl: 'http://127.0.0.1:1', model: 'default' }, undefined, { secure: false, accounts: [
    { username: 'chef', role: 'chef', verifier }, { username: 'pos', role: 'cashier', verifier },
    { username: 'owner', role: 'admin', verifier }, { username: 'lead', role: 'executive-chef', verifier },
  ] })
  onTestFinished(async () => { vi.unstubAllGlobals(); await app.close(); await store.close() })
  async function login(username: string) {
    const session = await app.inject({ method: 'POST', url: '/staff/sign-in', payload: { username, password } })
    expect(session.statusCode).toBe(200)
    const headers = { cookie: String(session.headers['set-cookie']).split(';')[0] }
    return {
      get: (path: string) => app.inject({ url: '/api/materials/' + path, headers }),
      put: (path: string, payload: object) => app.inject({ url: '/api/materials/' + path, headers, method: 'PUT', payload }),
      ask: (prompt: string) => app.inject({ method: 'POST', url: '/api/assistant', headers, payload: { prompt } }),
    }
  }
  return { app, store, login, chef: await login('chef'), cashier: await login('pos'), owner: await login('owner') }
}

type Session = Awaited<ReturnType<typeof fixture>>

async function checkAccess({ app, chef, cashier, store }: Omit<Session, 'owner' | 'login'>) {
  const inference = vi.fn()
  vi.stubGlobal('fetch', inference)
  expect((await app.inject('/api/materials/book')).statusCode).toBe(401)
  for (const path of ['book', 'catalog', 'trace?code=ING-0001', 'bills', 'settlements']) {
    expect((await cashier.get(path)).statusCode).toBe(403)
    expect((await chef.get(path)).statusCode).toBe(200)
  }
  for (const path of ['catalog', 'profile', 'bills', 'settlements', 'issues']) expect((await cashier.put(path, {})).statusCode).toBe(403)
  for (const prompt of ['Add ingredient House blend', 'New purchase bill from City Mill invoice A-7', 'Show stock of ING-0001']) {
    expect((await chef.ask(prompt)).json()).toEqual({ task: 'inventory' })
    expect((await cashier.ask(prompt)).statusCode).toBe(403)
  }
  expect((await chef.ask('Receive 2 kg of ING-0001')).json()).toEqual({ task: 'materials' })
  expect((await chef.ask('Pay supplier invoice now')).statusCode).toBe(422)
  expect(inference).not.toHaveBeenCalled()
  expect((await store.inventory.read()).movements).toHaveLength(0)
  expect(await store.materialBills.read()).toEqual([])
}

test('production staff can see suppliers, manage the catalogue and post invoices, including through Ask AI', async () => {
  const { app, store, chef, cashier, owner } = await fixture()
  await checkAccess({ app, chef, cashier, store })
  const unknown = { operationId: randomUUID(), kind: 'ingredient', name: 'ING-9999', quantity: 5 }
  expect((await chef.put('receipts', unknown)).statusCode).toBe(400)
  expect((await chef.put('bills', { lines: [] })).statusCode).toBe(400)
  const lines = [{ code: 'ING-0001', amount: 1200, tax: 15, quantity: 200 }]
  const bill = { operationId: randomUUID(), supplier: 'City Mill', invoiceNumber: 'A-7', invoiceDate: '2026-12-10', lines }
  await Promise.all([chef.put('bills', bill), chef.put('bills', bill)])
  expect((await owner.get('book')).json()).toMatchObject({
    bills: [{ ...bill, total: 1215, receivedBy: 'chef' }], view: { balances: [{ name: 'Wheat flour', available: 200 }] },
  })
  const { events } = await store.activity.read({ search: 'by chef' })
  expect(events.map(row => row.action).sort()).toEqual(['Materials received', 'Purchase bill posted'])
}, 30_000)

test('an executive chef can return stock while independent credits and payments require owner access', async () => {
  const { store, chef, owner, login } = await fixture()
  const lead = await login('lead')
  const date = '2026-12-10'
  const bill = await store.materialBills.receive({
    operationId: randomUUID(), supplier: 'City Mill', invoiceDate: date, invoiceNumber: 'A-7',
    lines: [{ code: 'ING-0001', amount: 1000, quantity: 100, tax: 0 }],
  }, 'chef')
  const fields = { date, amount: 100, billId: bill.operationId, reason: 'Supplier adjustment' }
  const returned = { ...fields, operationId: randomUUID(), action: 'return', quantity: 10,
    receiptId: bill.lines[0].receiptId, reference: 'CN-01' }
  expect((await chef.put('settlements', returned)).statusCode).toBe(403)
  expect((await lead.put('settlements', returned)).json()).toMatchObject({ actor: 'lead', action: 'return' })
  for (const action of ['credit', 'payment']) {
    const change = { ...fields, operationId: randomUUID(), action, reference: action + '01' }
    expect((await lead.put('settlements', change)).statusCode).toBe(403)
    expect((await owner.put('settlements', change)).json()).toMatchObject({ actor: 'owner', action })
  }
  expect((await chef.get('book')).json()).toMatchObject({
    settlements: [{ action: 'payment' }, { action: 'credit' }, { action: 'return' }],
    view: { balances: [{ name: 'Wheat flour', available: 90, returned: 10 }] },
  })
}, 30_000)
