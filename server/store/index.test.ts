import { payReviewed, reviewed, stockCoffee } from '../../tests/cleared-sale'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { expect, onTestFinished, test } from 'vitest'
import { nuArkBranding } from '../../shared/branding'
import { defaultSettings, receiptInfo } from '../../shared/settings'
import { payPracticeOrder, practiceOrder, reservePracticeOrder } from '../../tests/reservation-fixture'
import { openStore } from './index'

type Store = Awaited<ReturnType<typeof openStore>>

async function withStore<T>(work: (store: Store) => Promise<T>, ...options: Parameters<typeof openStore>) {
  const store = await openStore(...options)
  try {
    return await work(store)
  } finally {
    await store.close()
  }
}

test('a lost reply replays the same ₹180 receipt after restart, then a new order brings sales to ₹360', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'aurvenik-store-'))
  const fixedTime = () => new Date('2026-12-12T10:00:00Z')
  const first = practiceOrder()
  try {
    const saved = await withStore(store => payPracticeOrder(store, first), dir, fixedTime)
    expect(saved.total).toBe(18000)
    expect(saved.lines).toMatchObject([
      { name: 'Cappuccino', price: 12000 },
      { name: 'Sourdough Loaf', price: 6000 },
    ])
    await withStore(async (store) => {
      expect(await store.checkout(first)).toEqual(saved)
      expect(await store.today()).toMatchObject({ count: 1, total: 18000, sales: [saved] })
      const second = await payPracticeOrder(store, practiceOrder())
      expect(second.number).toBeGreaterThan(saved.number)
      expect((await store.stock.read()).bread.outlet).toBe(10)
      expect(await store.today()).toMatchObject({ count: 2, total: 36000, sales: [second, saved] })
    }, dir, fixedTime)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}, 30000)

test('concurrent submissions with one ID return one sale and reject a changed payload', async () => {
  await withStore(async (store) => {
    const input = practiceOrder()
    await reservePracticeOrder(store, input)
    await stockCoffee(store, 1)
    Object.assign(input, await reviewed(store, input))
    const [first, retry] = await Promise.all([store.checkout(input), store.checkout(input)])
    expect(retry).toEqual(first)
    expect(await store.checkout({ ...input, items: input.items.toReversed() })).toEqual(first)
    const serviceChange = { ...input, service: 'Dine in' as const }
    const quantityChange = { ...input, items: input.items.map(item => ({ ...item, quantity: 2 })) }
    await expect(store.checkout(serviceChange)).rejects.toMatchObject({ statusCode: 409 })
    await expect(store.checkout(quantityChange)).rejects.toMatchObject({ statusCode: 409 })
    expect(await store.today()).toMatchObject({ count: 1, total: 18000, sales: [first] })
  })
}, 15000)

test('an unknown item fails the whole sale and leaves the ID available for a corrected cart', async () => {
  await withStore(async (store) => {
    const input = practiceOrder()
    const items = [...input.items, { productId: 'missing', quantity: 1 }]
    await expect(store.checkout({ ...input, items })).rejects.toMatchObject({ statusCode: 400 })
    expect(await store.today()).toMatchObject({ count: 0, total: 0, sales: [] })
    await stockCoffee(store, 2)
    expect(await payReviewed(store, { ...input, items: [{ productId: 'coffee', quantity: 2 }] }))
      .toMatchObject({ total: 24000 })
  })
}, 15000)

test('midnight in India starts a new day and retrying yesterday’s checkout does not move it', async () => {
  let now = new Date('2026-12-12T18:29:59.999Z')
  await withStore(async (store) => {
    const first = practiceOrder()
    const sale = await payPracticeOrder(store, first)
    expect(await store.today()).toMatchObject({ day: '2026-12-12', count: 1 })
    now = new Date('2026-12-12T18:30:00Z')
    expect(await store.checkout(first)).toEqual(sale)
    expect(await store.today()).toEqual({ day: '2026-12-13', total: 0, count: 0, sales: [] })
    const saleToday = await payPracticeOrder(store, practiceOrder())
    expect(await store.today()).toEqual({ day: '2026-12-13', total: 18000, count: 1, sales: [saleToday] })
  }, undefined, () => now)
}, 15000)

async function scratchDirectory() {
  const dir = await mkdtemp(join(tmpdir(), 'aurvenik-settings-'))
  onTestFinished(() => rm(dir, { recursive: true, force: true }))
  return dir
}

const general = { ...defaultSettings.general, businessName: 'Bean', address: '42 Main St', phone: '12345' }
const receipt = { footer: 'Thank you!', showContact: false }
const ai = { enabled: true, baseUrl: 'http://localhost:11434', model: 'local-model' }

test('only explicitly saved sections persist, and resaving one preserves the others', async () => {
  const dir = await scratchDirectory()
  await withStore(async ({ settings }) => {
    expect(await settings.read()).toEqual({})
    await settings.write('receipt', receipt)
    expect(await settings.read()).toEqual({ receipt })
    await Promise.all([settings.write('ai', ai), settings.write('general', general)])
    await settings.write('receipt', receipt)
    expect(await settings.read()).toEqual({ general, receipt, ai })
  }, dir)
  const restored = await withStore(store => store.settings.read(), dir)
  expect(restored).toEqual({ general, receipt, ai })
}, 30000)

test('receipts retain their original details after changing settings and restarting', async () => {
  const dir = await scratchDirectory()
  const input = practiceOrder()
  const clock = () => new Date('2026-12-12T12:00:00Z')
  const first = await withStore(async store => {
    await store.settings.write('general', general)
    await store.settings.write('branding', nuArkBranding)
    const sale = await payPracticeOrder(store, input)
    expect(sale.receiptInfo).toEqual(receiptInfo({ ...defaultSettings, general, branding: nuArkBranding }))
    await store.settings.write('branding', defaultSettings.branding)
    await store.settings.write('general', { ...general, businessName: 'New name' })
    await store.settings.write('receipt', receipt)
    await store.settings.write('ai', ai)
    return sale
  }, dir, clock)
  await withStore(async store => {
    expect(await store.checkout(input)).toEqual(first)
    expect((await store.today()).sales).toEqual([first])
    const second = await payPracticeOrder(store, practiceOrder())
    const details = { businessName: 'New name', address: '', phone: '', footer: 'Thank you!' }
    expect(second.receiptInfo).toEqual({ ...details, branding: defaultSettings.branding })
    expect(JSON.stringify(second)).not.toContain(ai.baseUrl)
    expect(JSON.stringify(second)).not.toContain(ai.model)
  }, dir, clock)
}, 30000)

test('reopening a legacy sale never adds current receipt settings', async () => {
  const dir = await scratchDirectory()
  const input = practiceOrder()
  const clock = () => new Date('2026-12-12T12:00:00Z')
  const sale = await withStore(store => payPracticeOrder(store, input), dir, clock)
  expect(sale.receiptInfo).toEqual(receiptInfo(defaultSettings))
  const client = new PGlite(dir)
  try {
    await client.exec("UPDATE counter_sales SET receipt = receipt - 'receiptInfo'")
  } finally {
    await client.close()
  }
  delete sale.receiptInfo
  await withStore(async store => {
    await store.settings.write('general', general)
    expect(await store.checkout(input)).toStrictEqual(sale)
    expect((await store.today()).sales).toStrictEqual([sale])
  }, dir, clock)
}, 30000)
