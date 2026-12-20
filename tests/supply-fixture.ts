import { randomUUID } from 'node:crypto'
import { expect, type Page } from '@playwright/test'
import { button } from './batch-fixture'
import { askOwner } from './company-fixture'
import { employeePractice, field, owner, type Team } from './employee-fixture'
import { openWorkspace } from './workspace'

export const endpoint = '/api/materials/supply'
export const actor = { username: owner, role: 'admin' } as const
export const code = 'ING-0001'
export const supplier = 'City Mill'
export const dialog = (page: Page) => page.getByRole('dialog')
export const choice = (page: Page, name: string) => page.getByRole('combobox', { name, exact: true })
export const book = ({ store }: Team) => store.supply.read(actor)

export async function supplyPractice(page: Page, exercise: (team: Team) => Promise<void>) {
  await employeePractice(page, async team => {
    const { store, mapping } = team
    const workforce = await store.workforce.read()
    if (!workforce.company) throw new Error('Missing practice company')
    await store.workforce.save({
      id: randomUUID(), companyId: workforce.company.id, revision: workforce.revision,
      directoryRevision: workforce.directory.revision, change: { kind: 'mapping', mapping },
    }, owner)
    await exercise(team)
  })
}

export async function siteStock(page: Page, siteId: string) {
  await openWorkspace(page, 'Inventory management')
  await button(page, 'Site stock').click()
  await choice(page, 'Site').selectOption(siteId)
}

export async function review(page: Page) {
  await button(page, 'Review changes').click()
  await expect(button(page, 'Confirm changes')).toBeEnabled()
}

export async function confirm(page: Page, action: string) {
  await button(page, 'Confirm changes').press('Enter')
  await expect(dialog(page)).toHaveCount(0)
  await expect(page.getByText(action + ' saved.', { exact: true })).toBeVisible()
}

export async function retry(page: Page, action: string) {
  const attempts: unknown[] = []
  await page.route('**' + endpoint, async route => {
    if (route.request().method() !== 'PUT') return route.continue()
    attempts.push(route.request().postDataJSON())
    if (attempts.length > 1) return route.continue()
    expect((await route.fetch()).ok()).toBe(true)
    await route.abort('connectionreset')
  })
  await button(page, 'Confirm changes').click()
  await button(page, 'Retry save').click()
  await expect(dialog(page)).toHaveCount(0)
  await expect(page.getByText(action + ' saved.', { exact: true })).toBeVisible()
  expect(attempts).toHaveLength(2)
  expect(attempts[1]).toEqual(attempts[0])
  await page.unroute('**' + endpoint)
}

export async function delivery(page: Page, reference: string, quantity: string, prompted = false) {
  if (prompted) {
    await askOwner(page, `Receive ${quantity} of ${code} delivery ${reference} at BAK`)
    await expect(choice(page, 'Material')).toHaveValue(code)
    await expect(field(page, 'Delivery reference')).toHaveValue(reference)
    await expect(field(page, 'Accepted quantity')).toHaveValue(quantity)
  } else {
    await button(page, 'Receive delivery').click()
    await choice(page, 'Material').selectOption(code)
    await field(page, 'Delivery reference').fill(reference)
    await field(page, 'Accepted quantity').fill(quantity)
  }
  await field(page, 'Supplier').fill(supplier)
  await field(page, 'Lot').fill('LOT-' + reference)
}

export async function fitsPhone(page: Page) {
  expect(await dialog(page).evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
}
