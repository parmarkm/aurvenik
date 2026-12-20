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
