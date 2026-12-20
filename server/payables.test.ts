import { randomUUID } from 'node:crypto'
import { expect, onTestFinished, test, vi } from 'vitest'
import { buildSignedInApp } from '../tests/fixture-app'
import { counterFixture } from '../tests/menu-fixture'
import { date, payableOwner } from '../tests/payableFixture'
import type { PayableBook, PayableInput } from '../shared/payables'
import { suggestedCodes } from '../shared/payableJournal'
import type { PayablesService } from './ports/payables'
import { buildApp } from './app'

const url = '/api/company/payables'
const book: PayableBook = {
  books: { company: null, revision: 0, entries: [] }, revision: 0, entries: [], today: date, token: 'a'.repeat(64),
  sites: [], registrations: [], bills: [], supply: [], suppliers: [], returnable: {}, settlements: [], checks: [],
}
const payload: PayableInput = {
  operationId: randomUUID(), companyId: randomUUID(), revision: 0, token: book.token,
  change: { action: 'setup', mapping: suggestedCodes, date, reason: 'Fixture' },
}

function substitute(mode: string) {
  const copy = <T>(source: T): T => mode === 'memory' ? structuredClone(source) : JSON.parse(JSON.stringify(source))
  const payables: PayablesService = {
    read: vi.fn(async () => copy(book)),
    save: vi.fn(async input => copy({ ...input, actor: payableOwner.username, at: date, revision: 1, effect: { summary: 'OK' } })),
  }
  return {
    ...counterFixture(), checkout: vi.fn(), settings: { read: async () => ({}), write: vi.fn() },
    today: async () => ({ day: date, count: 0, total: 0, sales: [] }), payables,
  }
}

test.each(['memory', 'serialized'])('AP-11 · substitutable %s service receives only the signed identity', async mode => {
  const store = substitute(mode)
  const app = buildSignedInApp(store)
  onTestFinished(() => app.close())
  const result = await app.inject(url)
  expect(result.json()).toEqual(book)
  expect(result.headers['cache-control']).toBe('no-store')
  expect(store.payables.read).toHaveBeenCalledWith(payableOwner)
  const response = await app.inject({ method: 'PUT', url, payload })
  expect(response.json()).toMatchObject({ ...payload, actor: payableOwner.username, revision: 1 })
  expect(store.payables.save).toHaveBeenCalledWith(payload, payableOwner)
})

test('AP-11 · anonymous reads and approvals cannot reach the service', async () => {
  const store = substitute('memory')
  const app = buildApp(store)
  onTestFinished(() => app.close())
  expect((await app.inject(url)).statusCode).toBe(401)
  expect((await app.inject({ method: 'PUT', url, payload })).statusCode).toBe(401)
  expect(store.payables.read).not.toHaveBeenCalled()
  expect(store.payables.save).not.toHaveBeenCalled()
})
