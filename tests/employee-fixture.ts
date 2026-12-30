import { stockCoffee } from './cleared-sale'
import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'
import fastifyStatic from '@fastify/static'
import { expect, test, type Page } from '@playwright/test'
import { buildApp } from '../server/app'
import { openStore } from '../server/store'
import { button } from './batch-fixture'
import { prepareSites } from './sites-fixture'

type Store = Awaited<ReturnType<typeof openStore>>
export const field = (page: Page, name: string) => page.getByLabel(name, { exact: true })
export const path = '/api/staff/employees'
export const owner = 'fixture-owner'

async function accounts(store: Store) {
  const password = randomUUID(), barista = randomUUID()
  const initial = await store.directory.setup({ username: owner, password, operationId: randomUUID() })
  const team = await store.directory.save({
    operationId: randomUUID(), revision: initial.revision, username: 'chef',
    active: true, password: randomUUID(), role: 'executive-chef',
  }, owner)
  await store.directory.save({
    operationId: randomUUID(), revision: team.revision, username: 'sam',
    active: true, password: barista, role: 'cashier',
  }, owner)
  return { password, barista }
}

async function signIn(page: Page, password: string) {
  await field(page, 'Username').fill(owner)
  await field(page, 'Password').fill(password)
  await button(page, 'Sign in').click()
  await expect(button(page, 'Add Cappuccino')).toBeVisible()
}

export async function switchToBarista(page: Page, password: string) {
  const other = await page.context().newPage()
  try {
    await other.goto(page.url())
    await button(other, 'Switch account').click()
    await other.getByRole('combobox', { name: 'Account', exact: true }).selectOption('sam')
    await field(other, 'Password').fill(password)
    await button(other, 'Switch and continue').click()
    await expect(other.getByTitle('sam · Barista')).toBeVisible()
    await expect(page.getByTitle('sam · Barista')).toBeVisible()
  } finally {
    await other.close()
  }
}

async function prepare(store: Store) {
  const { password, barista } = await accounts(store)
  const { bakery, cafe } = await prepareSites(store)
  const mapping = { bakeryId: bakery.id, outletId: cafe.id }
  return { store, mapping, password, barista }
}

export type Team = Awaited<ReturnType<typeof prepare>>

export async function employeePractice(page: Page, exercise: (team: Team) => Promise<void>) {
  test.setTimeout(90_000)
  const store = await openStore()
  const app = buildApp(store)
  try {
    await stockCoffee(store)
    const team = await prepare(store)
    await app.register(fastifyStatic, { root: resolve('dist') })
    await page.goto(await app.listen({ host: '127.0.0.1', port: 0 }))
    await signIn(page, team.password)
    await exercise(team)
  } finally {
    await app.close()
    await store.close()
  }
}

export async function retryApproval(page: Page) {
  const attempts: string[] = []
  await page.route('**' + path, async route => {
    if (route.request().method() !== 'PUT') return route.continue()
    attempts.push(route.request().postDataJSON().id)
    if (attempts.length > 1) return route.continue()
    expect((await route.fetch()).ok()).toBe(true)
    await route.abort('connectionreset')
  })
  await button(page, 'Confirm employee').click()
  await button(page, 'Retry approval').click()
  await expect(button(page, 'Edit employee E01')).toBeVisible()
  expect(attempts[0]).toBeTruthy()
  expect(attempts).toEqual([attempts[0], attempts[0]])
  await page.unroute('**' + path)
}
