import { randomBytes, randomUUID, scryptSync } from 'node:crypto'
import { afterEach, expect, onTestFinished, test, vi } from 'vitest'
import type { Snapshot } from '../../shared/intelligence/report'
import { staffRoles, type StaffRole } from '../../shared/staff'
import { buildApp } from '../app'
import { openStore } from '../store'
import { intelligenceService } from './service'

const saved: Snapshot = { asOf: '2026-12-19T18:29:59.000Z', today: '2026-12-19', products: 4, materials: 7, signals: [] }
const next = { ...saved, asOf: '2026-12-19T18:30:59.000Z', today: '2026-12-20' }

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

test('a failed check shows the old report as stale, then recovers and expires without any browser requests', async () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date(saved.asOf))
  const check = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(next)
  const onFailure = vi.fn()
  const service = intelligenceService({ clock: () => new Date(), latest: async () => saved, check }, onFailure)
  service.start()
  service.start()
  await vi.advanceTimersByTimeAsync(0)
  expect(service.report()).toMatchObject({ state: 'failed', stale: true, snapshot: saved })
  expect(onFailure).toHaveBeenCalledTimes(1)
  await vi.advanceTimersByTimeAsync(60_000)
  expect(check).toHaveBeenCalledTimes(2)
  expect(service.report()).toMatchObject({ state: 'ready', stale: false, snapshot: next })
  vi.setSystemTime(new Date('2026-12-19T18:34:00Z'))
  expect(service.report().stale).toBe(true)
  await service.stop()
  expect(service.report().state).toBe('stopped')
})

test('a calendar change invalidates the previous day even if only a second has passed', async () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date(saved.asOf))
  const source = { clock: () => new Date(), latest: async () => undefined, check: async () => saved }
  const service = intelligenceService(source, vi.fn())
  service.start()
  await vi.advanceTimersByTimeAsync(0)
  expect(service.report().stale).toBe(false)
  await vi.advanceTimersByTimeAsync(1000)
  expect(service.report().stale).toBe(true)
  await service.stop()
})

const password = randomUUID()
const salt = randomBytes(16)
const verifier = salt.toString('hex') + ':' + scryptSync(password, salt, 64).toString('hex')
const accounts = staffRoles.map(role => ({ role, username: role, verifier }))

async function access(app: ReturnType<typeof buildApp>, username: StaffRole) {
  const signIn = await app.inject({ method: 'POST', url: '/staff/sign-in', payload: { username, password } })
  const cookie = String(signIn.headers['set-cookie']).split(';')[0]
  const headers = { cookie, 'x-aurvenik-session': signIn.json().context }
  return app.inject({ method: 'GET', url: '/api/intelligence', headers })
}

async function listening() {
  const store = await openStore(undefined, () => new Date(saved.asOf))
  const check = vi.spyOn(store.intelligence, 'check')
  const app = buildApp(store, undefined, undefined, { secure: false, accounts })
  onTestFinished(async () => { await app.close(); await store.close() })
  const outgoing = vi.fn()
  vi.stubGlobal('fetch', outgoing)
  await app.listen({ host: '127.0.0.1', port: 0 })
  return { app, store, check, outgoing }
}

test('the server checks on listen without a page, and only production staff can read the cached result', async () => {
  const { app, store, check, outgoing } = await listening()
  await vi.waitFor(async () => expect(await store.intelligence.latest()).toBeDefined(), { timeout: 10_000 })
  expect((await app.inject('/api/intelligence')).statusCode).toBe(401)
  for (const role of staffRoles) {
    const result = await access(app, role)
    const allowed = ['admin', 'executive-chef', 'chef'].includes(role)
    expect(result.statusCode).toBe(allowed ? 200 : 403)
    if (allowed) expect(result.json()).toMatchObject({ state: 'ready', stale: false, snapshot: { today: saved.today } })
    else expect(result.json()).not.toHaveProperty('snapshot')
  }
  expect(check).toHaveBeenCalledTimes(1)
  expect(outgoing).not.toHaveBeenCalled()
}, 45_000)
