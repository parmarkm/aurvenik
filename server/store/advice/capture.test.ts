import { approveRecipe, payReviewed, stockChai } from '../../../tests/cleared-sale'
import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, onTestFinished, test } from 'vitest'
import { productionForecast } from '../../../shared/advice/forecast'
import { openBakeryFixture } from '../../../tests/bakery-store'
import { openStore } from '../index'
import { shiftDay } from '../tradingDay'

const start = '2026-12-01'
const date = (day: number) => shiftDay(start, day)
const clock = (day: number) => new Date(date(day) + 'T08:00:00+05:30')
type Store = Awaited<ReturnType<typeof openStore>>

async function sale(store: Store, quantity: number, productId = 'chai') {
  if (productId === 'chai') await stockChai(store)
  else await approveRecipe(store, productId)
  return payReviewed(store, { operationId: randomUUID(), service: 'Takeaway', items: [{ productId, quantity }] })
}

async function row(store: Store, productId = 'chai', target?: number) {
  const input = await store.productionAdvice()
  const scenario = target === undefined ? undefined : { productId, target }
  return productionForecast(input, scenario).find(item => item.productId === productId)!
}

test('concurrent captures, scenario reads and restarts preserve the first real forecast and leave sales intact', async () => {
  const root = await mkdtemp(join(tmpdir(), 'aurvenik-forecast-'))
  let now = clock(0)
  let store = await openStore(root, () => now)
  onTestFinished(async () => { await store.close(); await rm(root, { recursive: true, force: true }) })
  await sale(store, 12)
  now = clock(1)
  expect((await row(store, 'chai', 40)).capturedAt).toBeUndefined()
  await Promise.all([store.captureForecast(), store.captureForecast()])
  await sale(store, 14)
  now = new Date(date(1) + 'T18:29:59Z')
  await store.captureForecast()
  expect(await row(store, 'chai', 40)).toMatchObject({ openingForecast: 12, capturedAt: clock(1).toISOString(), target: 40 })
  expect((await store.today()).count).toBe(1)
  await store.close()
  now = new Date(date(1) + 'T18:30:00Z')
  store = await openStore(root, () => now)
  expect((await row(store)).learning).toMatchObject({ samples: 1, meanError: 2,
    history: [{ day: date(1), base: 12, forecast: 12, late: false, sold: 14 }] })
  now = clock(30)
  expect((await row(store)).learning?.history).toEqual([])
}, 60_000)

test('persistent underestimation adjusts production only after validation and leaves the full-day override intact', async () => {
  let now = clock(0)
  const store = await openStore(undefined, () => now)
  onTestFinished(() => store.close())
  await sale(store, 10)
  for (let i = 1; i <= 7; i++) {
    now = clock(i)
    const { rows } = await store.captureForecast()
    expect(rows.find(r => r.productId === 'chai')?.learning?.adjustment).toBe(0)
    await sale(store, 10 + i * 2)
  }
  now = clock(8)
  const today = await row(store)
  expect(today.learning?.samples).toBe(7)
  expect(today.learning!.adjustment).toBeGreaterThan(0)
  expect(today.gap).toBe(today.learning!.base + today.learning!.adjustment)
  expect((await row(store, 'chai', 0)).gap).toBe(0)
  await store.captureForecast()
  await sale(store, 25)
  now = clock(9)
  expect((await row(store)).learning?.history[0].forecast).toBe(today.gap)
}, 40_000)

test('an observed outlet stockout survives replenishment, and production and late-approved waste reconcile', async () => {
  let now = clock(0)
  const store = await openBakeryFixture(undefined, () => now)
  onTestFinished(() => store.close())
  await store.captureForecast()
  const { number } = await store.batches.save({ operationId: randomUUID(), productId: 'bread', menuRevision: 0,
    quantity: 6, recipeRevision: 1, manufactured: start, days: 7 })
  await store.batches.complete(number, 5)
  const units = (quantity: number) => ({ quantity, operationId: randomUUID() })
  await store.batches.dispatch(number, units(4))
  await store.batches.receive(number, units(2))
  const items = [{ productId: 'bread', quantity: 2 }]
  const operationId = randomUUID()
  await store.stock.reserve({ orderId: operationId, command: randomUUID(), items })
  await store.checkout({ operationId, service: 'Takeaway', items })
  await store.captureForecast()
  await store.batches.receive(number, units(2))
  await store.captureForecast()
  const waste = await store.waste.report(number, 'bakery', { ...units(1), reason: 'Dropped', photo: 'evidence' }, 'chef')
  now = clock(1)
  expect((await row(store, 'bread')).learning?.history[0].waste).toBe(0)
  await store.waste.decide(number, waste.operationId, 'approved', 'admin')
  expect((await row(store, 'bread')).learning).toMatchObject({ samples: 0,
    history: [{ planned: 6, produced: 5, sold: 2, waste: 1, constrained: true }] })
}, 40_000)

async function receiveOneCup(store: Store) {
  for (const [name, quantity] of [['Coffee beans', 18], ['Milk', 120]] as const) {
    await store.materials.receive({ kind: 'ingredient', name, quantity, operationId: randomUUID() }, 'chef')
  }
}

test('café shortages, late captures, festivals and days without trading remain visible and unscored', async () => {
  let now = clock(0)
  const store = await openStore(undefined, () => now, true)
  onTestFinished(() => store.close())
  const periods = [{ id: randomUUID(), name: 'Market fair', type: 'festival' as const, start, end: start }]
  await store.planningCalendar.save({ operationId: randomUUID(), periods, revision: 0 }, 'owner')
  await store.captureForecast()
  await sale(store, 10)
  now = clock(1)
  await sale(store, 9)
  await store.captureForecast()
  now = clock(2)
  await store.captureForecast()
  now = clock(3)
  expect((await row(store)).learning).toMatchObject({ samples: 0, history: [
    { trading: false }, { late: true }, { event: true },
  ] })
  await receiveOneCup(store)
  await store.captureForecast()
  await sale(store, 1, 'coffee')
  await store.captureForecast()
  now = clock(4)
  expect((await row(store, 'coffee')).learning?.history[0]).toMatchObject({ sold: 1, constrained: true })
}, 40_000)
