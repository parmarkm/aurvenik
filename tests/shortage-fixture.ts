import { randomUUID, scryptSync } from 'node:crypto'
import { resolve } from 'node:path'
import fastifyStatic from '@fastify/static'
import { test, type Browser, type Page } from '@playwright/test'
import { buildApp } from '../server/app'
import { openBakeryFixture } from './bakery-store'

export type Store = Awaited<ReturnType<typeof openBakeryFixture>>
export const day = '2026-12-15'
export const password = randomUUID()
const salt = Buffer.alloc(16, 6)
const verifier = salt.toString('hex') + ':' + scryptSync(password, salt, 64).toString('hex')

function practiceApp(store: Store, prompt: boolean) {
  const assistant = prompt ? { baseUrl: 'http://127.0.0.1:1', model: 'default' } : undefined
  return buildApp(store, assistant, undefined, { secure: false, accounts: [
    { username: 'owner', role: 'admin', verifier }, { username: 'cashier', role: 'cashier', verifier },
  ] })
}

async function prepare(store: Store) {
  await store.closing.saveSettings({ cutoff: '02:00', secondSigner: 'owner' })
  const batch = await store.batches.save({
    operationId: randomUUID(), productId: 'bread', menuRevision: 0, recipeRevision: 1,
    quantity: 10, manufactured: day, days: 7,
  })
  await store.batches.complete(batch.number, 10)
  await store.batches.dispatch(batch.number, { operationId: randomUUID(), quantity: 7 })
  await store.batches.receive(batch.number, { operationId: randomUUID(), quantity: 7 })
  const items = [{ productId: 'bread', quantity: 5 }]
  const operationId = randomUUID()
  await store.stock.reserve({ orderId: operationId, command: randomUUID(), items })
  await store.checkout({ operationId, service: 'Dine in', items })
}

type Exercise = (owner: Page, store: Store, url: string) => Promise<void>

export async function practice(browser: Browser, prompt: boolean, exercise: Exercise) {
  test.setTimeout(90_000)
  const store = await openBakeryFixture(undefined, () => new Date(day + 'T15:00:00Z'))
  const app = practiceApp(store, prompt)
  const owner = await browser.newPage()
  try {
    await prepare(store)
    await app.register(fastifyStatic, { root: resolve('dist') })
    const url = await app.listen({ host: '127.0.0.1', port: 0 })
    await exercise(owner, store, url)
  } finally {
    await owner.close()
    await app.close()
    await store.close()
  }
}
