import { privacyNotice } from '../shared/customers'
import { randomUUID } from 'node:crypto'
import { expect, onTestFinished, test, vi } from 'vitest'
import { buildSignedInApp } from '../tests/fixture-app'
import { counterFixture } from '../tests/menu-fixture'
import type { Services } from './ports'

function counter() {
  return {
    ...counterFixture(), checkout: vi.fn(), settings: { read: async () => ({}), write: vi.fn() },
    today: async () => ({ day: '2026-12-20', count: 0, total: 0, sales: [] }),
  }
}

const url = '/api/company/books'
const snapshot = { company: null, revision: 0, entries: [] }

test.each(['memory', 'serialized'])('Books works without company storage using %s', async kind => {
  const bytes = JSON.stringify(snapshot)
  const ledger: Services['books'] = {
    books: async () => kind === 'memory' ? structuredClone(snapshot) : JSON.parse(bytes),
    saveBook: vi.fn(),
  }
  const app = buildSignedInApp({ ...counter(), books: ledger })
  onTestFinished(() => app.close())
  expect((await app.inject(url)).json()).toEqual(snapshot)
  expect((await app.inject('/api/company')).statusCode).toBe(404)
  expect((await app.inject('/api/sales/today')).json().total).toBe(0)
  expect(ledger.saveBook).not.toHaveBeenCalled()
})

test('a legacy combined adapter still works and a replacement ledger takes priority', async () => {
  const company = {
    read: async () => null, create: vi.fn(), profile: vi.fn(), saveProfile: vi.fn(),
    documents: vi.fn(), document: vi.fn(), registrations: vi.fn(), recordRegistration: vi.fn(),
    brand: vi.fn(), linkBrand: vi.fn(), sites: vi.fn(), addSite: vi.fn(), previewMapping: vi.fn(),
    books: vi.fn(async () => snapshot), saveBook: vi.fn(),
  }
  const legacy = buildSignedInApp({ ...counter(), company })
  const books = { books: vi.fn(async () => snapshot), saveBook: vi.fn() }
  const replacement = buildSignedInApp({ ...counter(), company, books })
  onTestFinished(async () => { await legacy.close(); await replacement.close() })
  expect((await legacy.inject(url)).json()).toEqual((await replacement.inject(url)).json())
  expect(company.books).toHaveBeenCalledOnce()
  expect(books.books).toHaveBeenCalledOnce()
})

test('the customer service can be replaced without any company or sales storage', async () => {
  const missing = { customer: null, orders: [] }
  const customers: NonNullable<Services['customers']> = {
    lookup: vi.fn(async () => structuredClone(missing)), save: vi.fn(), target: vi.fn(), verify: vi.fn(),
  }
  const app = buildSignedInApp({ ...counter(), customers })
  onTestFinished(() => app.close())
  const payload = { phone: '98765 43210', consent: true }
  const response = await app.inject({ method: 'POST', url: '/api/customers/lookup',
    payload: { ...payload, ...privacyNotice } })
  expect(response.json()).toEqual(missing)
  expect(customers.lookup).toHaveBeenCalledExactlyOnceWith(
    { ...payload, phone: '+919876543210' }, { username: 'fixture-owner', role: 'admin' },
  )
})

test('a counter with no customer service rejects a linked sale and still accepts walk-ins', async () => {
  const store = counter()
  const app = buildSignedInApp(store)
  onTestFinished(() => app.close())
  const sale = { operationId: randomUUID(), service: 'Takeaway', items: [{ productId: 'coffee', quantity: 1 }] }
  const customer = { id: randomUUID(), revision: 1 }
  const path = { method: 'POST' as const, url: '/api/checkout' }
  expect((await app.inject({ ...path, payload: { ...sale, customer } })).statusCode).toBe(400)
  expect(store.checkout).not.toHaveBeenCalled()
  expect((await app.inject({ ...path, payload: sale })).statusCode).toBe(200)
  expect(store.checkout).toHaveBeenCalledExactlyOnceWith(sale, 'fixture-owner')
})
