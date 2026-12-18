import { resolve } from 'node:path'
import fastifyStatic from '@fastify/static'
import { expect, test, type Page } from '@playwright/test'
import { buildApp } from '../server/app'
import { openStore } from '../server/store'
import { addLoaf, ask, login, staff } from './practice-day/setup'
import { approve, report, sign } from './practice-day/handoff'
import { bake, deliver, interruptedSale } from './practice-day/foundation'

type Store = Awaited<ReturnType<typeof openStore>>
type Team = { owner: Page; chef: Page; cashier: Page }
const day = '2026-12-15'
const at = (time: string) => new Date(day + 'T' + time + ':00+05:30')

async function setup(url: string, { owner, chef, cashier }: Team) {
  await owner.goto(url)
  const accounts = await staff(owner)
  await addLoaf(owner, '')
  await chef.goto(url)
  await login(chef, accounts.chef)
  await cashier.goto(url)
  await login(cashier, accounts.cashier)
}

async function shift(team: Team, store: Store, advance: (hour: string) => void) {
  const { owner, chef, cashier } = team
  await bake(chef, store, advance)
  advance('09:40')
  await deliver(chef, cashier, store)
  const active = await interruptedSale(cashier, store)
  await report(active)
  await approve(owner)
  advance('22:55')
  await sign(active, owner)
  await ask(owner, 'Show activity for batch 1')
  await expect(owner.getByLabel('Search activity')).toHaveValue('batch #1')
  await expect(owner.getByText(/1 order · ₹300.00 counted/)).toHaveCount(2)
  for (const title of ['Cart recovered', 'Cash sale', 'Disposal approved', 'Close signed']) {
    await expect(owner.getByText(title, { exact: true })).toBeVisible()
  }
}

async function audit(store: Store) {
  const { events, more } = await store.activity.read({ search: 'batch #1' })
  if (more) events.push(...(await store.activity.read({ search: 'batch #1', before: events.at(-1)!.number })).events)
  const staff = (name: string) => events.filter(event => event.action === name).map(event => event.actor)
  expect(staff('Output confirmed')).toEqual(['baker'])
  expect(staff('Dispatched from bakery')).toEqual(['baker', 'baker'])
  expect(staff('Received at outlet')).toEqual(['barista', 'barista', 'barista'])
  expect(staff('Cart recovered')).toEqual(['barista'])
  expect(staff('Cash sale')).toEqual(['barista'])
  expect(staff('Close signed')).toEqual(['owner'])
  const { plans: [batch] } = await store.batches.read()
  const [first, second] = batch.dispatches!
  expect(batch.receipts?.map(item => item.dispatchId)).toEqual([first.operationId, second.operationId, first.operationId])
  expect((await store.activity.read({ search: first.operationId })).events).toHaveLength(3)
}

async function verifyRestart(path: string) {
  const store = await openStore(path, () => new Date('2026-12-17T00:00:00+05:30'))
  try {
    await audit(store)
    expect(await store.closing.saved(day)).toMatchObject({
      preview: { cash: 30000, orders: 1, stock: [{ produced: 10, sold: 5, waste: 1, bakery: 3, outlet: 1 }] },
      submittedBy: 'barista', signature: { by: 'owner' },
    })
    expect((await store.dashboard.read(true)).batches).toMatchObject([{
      expired: true, bakery: 3, transit: 0, outlet: 1, availableOutlet: 0, availableBakery: 0, reserved: 0,
    }])
  } finally { await store.close() }
}

test('Nu’Ark shift with piece and bulk handoffs, interrupted sale and a traceable close', async ({ browser, page }, info) => {
  test.setTimeout(240_000)
  let now = at('08:00')
  await page.setViewportSize({ width: 1280, height: 960 })
  const path = info.outputPath('foundation-db')
  const store = await openStore(path, () => now)
  const app = buildApp(store, { baseUrl: 'http://127.0.0.1:1', model: 'default' })
  const chef = await browser.newPage()
  const counter = await browser.newContext({ viewport: { width: 1280, height: 980 } })
  try {
    await app.register(fastifyStatic, { root: resolve('dist') })
    const url = await app.listen({ host: '127.0.0.1', port: 0 })
    const team = { owner: page, chef, cashier: await counter.newPage() }
    await setup(url, team)
    await shift(team, store, time => { now = at(time) })
  } finally {
    await Promise.all([chef.close(), counter.close(), page.close()])
    await app.close()
    await store.close()
  }
  await verifyRestart(path)
})
