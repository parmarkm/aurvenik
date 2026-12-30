import { reviewed, stockCoffee } from '../tests/cleared-sale'
import { createHash, randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, onTestFinished, test, vi } from 'vitest'
import { defaultBranding, nuArkBranding } from '../shared/branding'
import { counterFixture } from '../tests/menu-fixture'
import { buildSignedInApp as buildApp } from '../tests/fixture-app'
import { maxLogoBytes } from './logo-png'
import { openStore } from './store'

// A Chromium canvas export with two IDAT chunks and one transparent pixel.
const data = 'iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAEElEQVR4AWJiAAKhdNf/AAAAAP//'
  + 'j9KUcAAAAAZJREFUAwADIQHAHycbpgAAAABJRU5ErkJggg=='
const png = Buffer.from(data, 'base64')
const id = createHash('sha256').update(png).digest('hex')
const path = '/api/branding/logos'
const upload = { method: 'POST', url: path, payload: { data } } as const
const settings = { method: 'PUT', url: '/api/settings/branding' } as const
const branding = { ...nuArkBranding, primaryLogo: id }

async function withCounter(dir: string, work: (app: ReturnType<typeof buildApp>, store: Awaited<ReturnType<typeof openStore>>) => Promise<void>) {
  const store = await openStore(dir, () => new Date('2026-12-13T11:00:00Z'))
  const app = buildApp(store)
  try {
    await work(app, store)
  } finally {
    await app.close()
    await store.close()
  }
}

test('duplicate uploads share immutable bytes and old receipts keep the logo after a restart', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'aurvenik-logos-'))
  onTestFinished(() => rm(dir, { recursive: true, force: true }))
  await withCounter(dir, async (app, store) => {
    const responses = await Promise.all([app.inject(upload), app.inject(upload)])
    for (const response of responses) expect(response.json()).toEqual({ id })
    expect((await app.inject({ ...settings, payload: branding })).json().branding).toEqual(branding)
    await stockCoffee(store, 1)
    const payload = await reviewed(store, {
      operationId: randomUUID(), service: 'Dine in', items: [{ productId: 'coffee', quantity: 1 }],
    }, 'fixture-owner')
    const paid = await app.inject({ method: 'POST', url: '/api/checkout', payload })
    expect(paid.json().receiptInfo.branding).toEqual(branding)
    expect((await app.inject({ ...settings, payload: defaultBranding })).statusCode).toBe(200)
  })
  await withCounter(dir, async app => {
    expect((await app.inject('/api/settings')).json().branding).toEqual(defaultBranding)
    const sale = (await app.inject('/api/sales/today')).json().sales[0]
    expect(sale.receiptInfo.branding.primaryLogo).toBe(id)
    const image = await app.inject(path + '/' + id)
    expect(image.headers['content-type']).toBe('image/png')
    expect(image.headers['x-content-type-options']).toBe('nosniff')
    expect(image.rawPayload).toEqual(png)
  })
}, 30000)

function counter(hasLogos = true) {
  const logos = { read: vi.fn(), save: vi.fn(), has: vi.fn(async () => false) }
  const storage = { read: async () => ({}), write: vi.fn() }
  const app = buildApp({
    ...counterFixture(), checkout: vi.fn(), today: vi.fn(), settings: storage, logos: hasLogos ? logos : undefined,
  })
  onTestFinished(async () => { await app.close() })
  return { app, logos, storage }
}

test('rejects malformed, cross-site or oversized uploads and preserves the default API limit', async () => {
  const { app, logos } = counter()
  for (const payload of [
    { data: png.subarray(0, 12).toString('base64') }, { data: 'data:image/png;base64,' + data },
    { data: data + '!' }, { data, id }, { data: Buffer.from('<svg/>').toString('base64') },
  ]) {
    expect((await app.inject({ ...upload, payload })).statusCode).toBe(400)
  }
  const headers = { 'sec-fetch-site': 'cross-site' }
  expect((await app.inject({ ...upload, headers })).statusCode).toBe(403)
  const oversized = { data: Buffer.alloc(maxLogoBytes + 1).toString('base64') }
  expect((await app.inject({ ...upload, payload: oversized })).statusCode).toBe(413)
  const payload = { data: Buffer.alloc(20000).toString('base64') }
  expect((await app.inject({ ...upload, payload })).statusCode).toBe(400)
  expect((await app.inject({ ...settings, payload })).statusCode).toBe(413)
  expect(logos.save).not.toHaveBeenCalled()
})

test('unknown logo IDs cannot be fetched or saved in either slot', async () => {
  const { app, logos, storage } = counter()
  expect((await app.inject(path + '/not-a-digest')).statusCode).toBe(404)
  expect(logos.read).not.toHaveBeenCalled()
  expect((await app.inject(path + '/' + id)).statusCode).toBe(404)
  for (const payload of [branding, { ...defaultBranding, secondaryLogo: id }]) {
    expect((await app.inject({ ...settings, payload })).statusCode).toBe(400)
  }
  expect(storage.write).not.toHaveBeenCalled()
})

test('settings-only fixtures support built-in choices without accepting unchecked hashes', async () => {
  const { app, storage } = counter(false)
  expect((await app.inject({ ...settings, payload: branding })).statusCode).toBe(400)
  const builtIn = { ...nuArkBranding, secondaryLogo: 'none' }
  expect((await app.inject({ ...settings, payload: builtIn })).statusCode).toBe(200)
  expect(storage.write).toHaveBeenCalledExactlyOnceWith('branding', builtIn)
})
