import { resolve } from 'node:path'
import fastifyStatic from '@fastify/static'
import { expect, test, type Page } from '@playwright/test'
import { buildApp } from '../server/app'
import { openStore } from '../server/store'
import { approve, dispatch, receive, report, sell, sign } from './practice-day/handoff'
import { addLoaf, login, prepare, staff, start } from './practice-day/setup'

type Store = Awaited<ReturnType<typeof openStore>>
type Team = { owner: Page; chef: Page; cashier: Page }
const day = '2026-12-15'
const at = (time: string) => new Date(time + ':00+05:30')

async function checkMaterials(store: Store) {
  const { movements, balances } = await store.inventory.read()
  expect(movements.filter(row => row.type === 'use')).toHaveLength(3)
  expect(balances).toEqual(expect.arrayContaining([
    expect.objectContaining({ name: 'Flour', used: 500, available: 250 }),
    expect.objectContaining({ name: 'Water', used: 300, available: 200 }),
    expect.objectContaining({ name: 'Bread bag', used: 10, available: 2 }),
  ]))
}

async function openShift(url: string, { owner, chef }: Team, store: Store) {
  await owner.goto(url)
  const accounts = await staff(owner)
  await addLoaf(owner)
  await chef.goto(url)
  await login(chef, accounts.chef)
  await prepare(chef)
  await start(chef)
  await checkMaterials(store)
  expect((await store.dashboard.read(true)).batches).toMatchObject([{ produced: 0, availableOutlet: 0 }])
  return accounts.cashier
}

async function atCounter(store: Store, cashier: Page) {
  await receive(cashier)
  expect((await store.batches.read()).plans[0].receipts).toHaveLength(1)
  await sell(cashier)
  expect(await store.dashboard.read(true)).toMatchObject({
    sales: { total: 30000, count: 1, units: 5 },
    batches: [{ produced: 10, bakery: 3, transit: 0, sold: 5, outlet: 2, reserved: 0, waste: 0 }],
  })
  await report(cashier)
  expect((await store.dashboard.read(true)).batches).toMatchObject([{ pendingWaste: 1, outlet: 2, availableOutlet: 1 }])
}

async function runDay(url: string, team: Team, store: Store, advance: (time: string) => void) {
  const account = await openShift(url, team, store)
  advance('09:30')
  await dispatch(team.chef)
  await team.cashier.goto(url)
  await login(team.cashier, account)
  advance('10:00')
  await atCounter(store, team.cashier)
  await approve(team.owner)
  advance('22:55')
  await sign(team.cashier, team.owner)
}

async function checkRestart(path: string) {
  let now = at('2026-12-16T01:59')
  const store = await openStore(path, () => now)
  try {
    await checkMaterials(store)
    expect(await store.closing.saved(day)).toMatchObject({
      input: { cash: 30000, counts: { 1: { bakery: 3, outlet: 1 } } },
      preview: { cash: 30000, orders: 1, stock: [{ produced: 10, sold: 5, waste: 1, bakery: 3, outlet: 1 }] },
      submittedBy: 'barista', signature: { by: 'owner' },
    })
    expect(await store.today()).toMatchObject({ day, total: 30000, count: 1 })
    now = at('2026-12-16T02:00')
    expect(await store.today()).toMatchObject({ day: '2026-12-16', total: 0, count: 0 })
    now = at('2026-12-16T23:59')
    expect((await store.dashboard.read(true)).batches).toMatchObject([{ availableOutlet: 1, availableBakery: 3 }])
    now = at('2026-12-17T00:00')
    expect((await store.dashboard.read(true)).batches).toMatchObject([
      { expired: true, outlet: 1, bakery: 3, availableOutlet: 0, availableBakery: 0 },
    ])
  } finally { await store.close() }
}

test('Nu’Ark practice day from account setup to a signed close, restart, cutoff and expiry', async ({ browser, page }, info) => {
  test.setTimeout(180_000)
  let time = '08:00'
  const path = info.outputPath('practice-db')
  const store = await openStore(path, () => at(day + 'T' + time))
  const app = buildApp(store, { baseUrl: 'http://127.0.0.1:1', model: 'default' })
  const chef = await browser.newPage()
  const cashier = await browser.newPage()
  try {
    await app.register(fastifyStatic, { root: resolve('dist') })
    const url = await app.listen({ host: '127.0.0.1', port: 0 })
    await runDay(url, { owner: page, chef, cashier }, store, value => { time = value })
  } finally {
    await Promise.all([chef.close(), cashier.close(), page.close()])
    await app.close()
    await store.close()
  }
  await checkRestart(path)
})
