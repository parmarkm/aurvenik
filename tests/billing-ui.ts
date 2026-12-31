import type { MemberDirectory } from '../server/ports/members'
import type { DiscountSource, EntitlementSource } from '../server/ports/discounts'
import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'
import fastifyStatic from '@fastify/static'
import { expect, test, type Page } from '@playwright/test'
import { buildApp } from '../server/app'
import { openStore } from '../server/store'
import { button } from './batch-fixture'
import { billingClock, billingOwner, setupBilling } from './billingFixture'
import { field } from './employee-fixture'

type Store = Awaited<ReturnType<typeof openStore>>
type Team = Awaited<ReturnType<typeof setupBilling>> & { store: Store; barista: string; ownerPassword: string }
export const choice = (page: Page, name: string) => page.getByRole('combobox', { name, exact: true })
export const preview = (page: Page) => page.getByRole('article', { name: 'Billing preview' })
export const main = (page: Page) => page.getByRole('main')

async function accounts(store: Store) {
  const password = randomUUID(), barista = randomUUID()
  const actor = billingOwner.username
  const setup = await store.directory.setup({ username: actor, password, operationId: randomUUID() })
  await store.directory.save({
    operationId: randomUUID(), revision: setup.revision, username: 'sam', active: true, role: 'cashier', password: barista,
  }, actor)
  return { password, barista }
}

export async function practice(
  page: Page, run: (sample: Team) => Promise<void>, configured = true, sandbox = false, discounts?: DiscountSource,
  members?: MemberDirectory, entitlements?: EntitlementSource,
) {
  test.setTimeout(150_000)
  const store = await openStore(undefined, billingClock, false, undefined, sandbox, discounts, members, entitlements)
  const app = buildApp(store)
  try {
    const { password, barista } = await accounts(store)
    const setup = await setupBilling(store, configured)
    await app.register(fastifyStatic, { root: resolve('dist') })
    await page.goto(await app.listen({ host: '127.0.0.1', port: 0 }))
    await field(page, 'Username').fill(billingOwner.username)
    await field(page, 'Password').fill(password)
    await button(page, 'Sign in').click()
    await expect(button(page, 'Add Cappuccino')).toBeVisible()
    await run({ ...setup, store, barista, ownerPassword: password })
  } finally {
    await app.close()
    await store.close()
  }
}

export async function review(page: Page) {
  await button(page, 'Review changes').press('Enter')
  await expect(button(page, 'Confirm changes')).toBeVisible()
}

export async function saved(page: Page, revision: number) {
  await expect(main(page).getByRole('status').filter({ hasText: 'Saved · B' + revision })).toBeVisible()
  await expect(button(page, 'Refresh billing')).toBeVisible()
}

export async function confirm(page: Page, revision: number) {
  await button(page, 'Confirm changes').press('Enter')
  await saved(page, revision)
}

export async function fits(page: Page) {
  const surface = page.getByRole('dialog').or(main(page))
  expect(await surface.evaluateAll(elements => elements.every(el => el.scrollWidth <= el.clientWidth + 1)
    && document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true)
}

export async function buyer(page: Page) {
  await expect(field(page, 'Buyer name')).toHaveCount(0)
  await page.getByRole('checkbox', { name: /permission/ }).check()
  await field(page, 'Buyer name').fill('Example Buyer')
  await field(page, 'Billing address').fill('Market Lane')
  await choice(page, 'Billing state').selectOption('29')
  await field(page, 'PIN code').fill('560001')
  await field(page, 'Buyer GSTIN (optional)').fill('29ABCDE1234F1Z5')
}

export async function compare(page: Page, expected: string[], target = preview(page)) {
  for (const value of expected) await expect(target).toContainText(value)
  await fits(page)
}
