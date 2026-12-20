import { randomUUID } from 'node:crypto'
import { expect, onTestFinished, test, vi } from 'vitest'
import { buildSignedInApp } from '../tests/fixture-app'
import { counterFixture } from '../tests/menu-fixture'
import { baker, owner, setupStudio, studioClock, studioFormula, studioInput } from '../tests/studioFixture'
import { StudioError, type StudioBook } from '../shared/studio'
import type { StudioService } from './ports/studio'
import { withSessionCheck } from './operator'
import { openStore } from './store'

const siteId = randomUUID()
const studio: StudioBook = {
  sites: [], revision: 0, actor: owner, links: [], materials: [], references: [], evidence: [], drafts: [],
  trials: { runs: [], releases: [], reviews: [] },
}

function substitute(mode: string) {
  const service: StudioService = {
    read: async () => mode === 'memory' ? structuredClone(studio) : JSON.parse(JSON.stringify(studio)),
    file: vi.fn(), reference: vi.fn(), cancel: vi.fn(), save: vi.fn(),
    preview: vi.fn(async () => { throw new StudioError('Invalid', 400) }),
  }
  const app = buildSignedInApp({
    ...counterFixture(), checkout: vi.fn(), settings: { read: async () => ({}), write: vi.fn() },
    today: async () => ({ day: '2026-12-20', count: 0, total: 0, sales: [] }), studio: service,
  })
  onTestFinished(() => app.close())
  return { service, app }
}

test.each(['memory', 'serialized'])('RCP-05 %s adapter gets exact bytes only on the authorized route', async mode => {
  const { service, app } = substitute(mode)
  const url = '/api/studio'
  const snapshot = await app.inject(url)
  expect(snapshot.json()).toEqual(studio)
  expect(snapshot.headers['cache-control']).toBe('no-store')
  const payload = Buffer.from(' '.repeat(20000) + '{"a":1,"a":2}')
  const headers = { 'content-type': 'application/json' }
  const path = url + '/preview?siteId=' + siteId
  expect((await app.inject({ method: 'POST', url: path, payload, headers })).statusCode).toBe(400)
  expect(service.preview).toHaveBeenCalledWith(payload, siteId, owner)
  expect((await app.inject({ method: 'PUT', url: '/api/recipes', payload, headers })).statusCode).toBe(413)
  expect((await app.inject({ method: 'PUT', url, payload: { signedBy: 'Typed' } })).statusCode).toBe(400)
  expect(service.save).not.toHaveBeenCalled()
})

test('a revoked session rolls the private command back even when access changes before commit', async () => {
  const store = await openStore(undefined, studioClock)
  onTestFinished(() => store.close())
  const { siteId, studio } = await setupStudio(store)
  const input = studioInput(siteId, 0, { action: 'saveDraft', expected: 0, reason: 'Rehearsal', formula: studioFormula() })
  let checks = 0
  const pending = new Promise((resolve, reject) => {
    withSessionCheck(() => ++checks === 1, () => { studio.save(input, baker).then(resolve, reject) })
  })
  await expect(pending).rejects.toMatchObject({ statusCode: 403 })
  expect(checks).toBe(2)
  expect((await studio.read(siteId, owner)).drafts).toHaveLength(0)
  expect((await store.activity.read({ search: input.operationId })).events).toHaveLength(0)
})
