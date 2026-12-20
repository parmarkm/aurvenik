import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'
import fastifyStatic from '@fastify/static'
import { expect, test, type Page } from '@playwright/test'
import { buildApp } from '../server/app'
import { openStore } from '../server/store'
import { button } from './batch-fixture'
import { field } from './employee-fixture'
import { payableClock, payableOwner, setupPayables } from './payableFixture'

type Store = Awaited<ReturnType<typeof openStore>>
export type Setup = Awaited<ReturnType<typeof setupPayables>> & { store: Store; password: string }
export const endpoint = '/api/company/payables'
export const main = (page: Page) => page.getByRole('main')

async function accounts(store: Store) {
  const username = payableOwner.username
  const owner = randomUUID(), password = randomUUID()
  await store.directory.setup({ username, password: owner, operationId: randomUUID() })
  await store.directory.save({
    operationId: randomUUID(), revision: 1, username: 'sam', active: true, role: 'cashier', password,
  }, username)
  return { owner, password }
}

export async function practice(page: Page, run: (example: Setup) => Promise<void>, start = true) {
  test.setTimeout(150_000)
  const store = await openStore(undefined, payableClock)
  const app = buildApp(store)
  try {
    const { owner, password } = await accounts(store)
    const setup = await setupPayables(store, start, start)
    await app.register(fastifyStatic, { root: resolve('dist') })
    await page.goto(await app.listen({ host: '127.0.0.1', port: 0 }))
    await field(page, 'Username').fill(payableOwner.username)
    await field(page, 'Password').fill(owner)
    await button(page, 'Sign in').click()
    await expect(button(page, 'Add Cappuccino')).toBeVisible()
    await run({ ...setup, store, password })
  } finally {
    await app.close()
    await store.close()
  }
}

export async function review(page: Page, reason = 'Practice records checked') {
  await field(page, 'Reason').fill(reason)
  await button(page, 'Review changes').press('Enter')
  await expect(button(page, 'Confirm changes')).toBeVisible()
}

export async function confirm(page: Page) {
  await button(page, 'Confirm changes').press('Enter')
  await expect(main(page).getByRole('status').filter({ hasText: 'Saved ·' })).toBeVisible()
  await expect(button(page, 'Refresh payables')).toBeVisible()
}

export async function fits(page: Page) {
  expect(await page.evaluate(() => {
    const content = document.querySelector('main')!
    return content.scrollWidth <= content.clientWidth && document.documentElement.scrollWidth <= innerWidth
  })).toBe(true)
}
