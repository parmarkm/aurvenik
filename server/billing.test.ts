import { randomUUID } from 'node:crypto'
import { expect, onTestFinished, test, vi } from 'vitest'
import { buildSignedInApp } from '../tests/fixture-app'
import { counterFixture } from '../tests/menu-fixture'
import { suggestedCodes } from '../shared/billingJournal'
import type { BillingService } from './ports/billing'

const owner = { username: 'fixture-owner', role: 'admin' } as const
const path = '/api/company/billing'

function counter(billing?: BillingService) {
  const app = buildSignedInApp({
    ...counterFixture(), billing, checkout: vi.fn(), today: vi.fn(),
    settings: { read: async () => ({}), write: vi.fn() },
  })
  onTestFinished(() => app.close())
  return app
}

function proposal() {
  const terms = { advance: 'none', days: 12 }
  const change = { kind: 'setup', policy: { terms, mapping: suggestedCodes } }
  return { companyId: randomUUID(), revision: 1, id: randomUUID(), change }
}

test.each(['direct', 'serialized'])('SAL-10 · interchangeable %s service receives typed approvals under the signed-in identity', async mode => {
  const preview = { proof: 'a'.repeat(64) }
  const billing = { read: vi.fn(), save: vi.fn(), document: vi.fn(), preview: vi.fn() }
  billing.preview.mockResolvedValue(mode === 'direct' ? preview : JSON.parse(JSON.stringify(preview)))
  billing.read.mockResolvedValue({ rows: [] })
  billing.save.mockResolvedValue({ revision: 2 })
  billing.document.mockResolvedValue({ number: 'TI/2026/000001' })
  const app = counter(billing)
  const draft = proposal()
  const view = await app.inject(path + '?receipt=31')
  expect(view.headers['cache-control']).toBe('no-store')
  expect(billing.read).toHaveBeenCalledExactlyOnceWith(owner, 31)
  const review = await app.inject({ method: 'POST', url: path + '/preview', payload: draft })
  expect(review.json()).toEqual(preview)
  expect(billing.preview).toHaveBeenCalledExactlyOnceWith(draft, owner)
  expect(billing.save).not.toHaveBeenCalled()
  const input = { ...draft, ...review.json() }
  const result = await app.inject({ method: 'PUT', url: path, payload: input })
  expect(result.json()).toEqual({ revision: 2 })
  expect(billing.save).toHaveBeenCalledExactlyOnceWith(input, owner)
  const paper = await app.inject({ method: 'POST', url: path + '/document', payload: { id: draft.id } })
  expect(paper.headers['cache-control']).toBe('no-store')
  expect(billing.document).toHaveBeenCalledExactlyOnceWith(draft.id, owner)
})

test('SAL-10 · reject private queries, fabricated calculations and incomplete approvals before dispatch', async () => {
  const billing = { read: vi.fn(), save: vi.fn(), document: vi.fn(), preview: vi.fn() }
  const app = counter(billing)
  for (const query of ['?receipt=-2', '?buyer=address', '?receipt=1&receipt=2', '?receipt=99999999999']) {
    expect((await app.inject(path + query)).statusCode).toBe(400)
  }
  const draft = proposal()
  for (const extra of [{ actor: 'admin' }, { amount: 2 }, { proof: 'a'.repeat(64) }]) {
    const review = await app.inject({ method: 'POST', url: path + '/preview', payload: { ...draft, ...extra } })
    expect(review.statusCode).toBe(400)
  }
  expect((await app.inject({ method: 'PUT', url: path, payload: draft })).statusCode).toBe(400)
  const request = { method: 'POST' as const, url: path + '/document', payload: { id: draft.id, actor: 'admin' } }
  expect((await app.inject(request)).statusCode).toBe(400)
  for (const method of Object.values(billing)) expect(method).not.toHaveBeenCalled()
})

test('SAL-10 · the counter can still be installed without Billing', async () => {
  const app = counter()
  expect((await app.inject(path)).statusCode).toBe(404)
  expect((await app.inject('/api/menu')).statusCode).toBe(200)
})
