import { randomUUID } from 'node:crypto'
import { expect, type Page } from '@playwright/test'
import { test, type Counter, type Store } from './pos-outlet-fixture'
import { button } from './batch-fixture'
import { choice, fits } from './billing-ui'
import { legalName } from './company-fixture'
import { owner, path, switchToBarista } from './employee-fixture'
import { find, modal, openCart, prompt } from './member-ui'
import { ask } from './practice-day/setup'
import { prepareSites } from './sites-fixture'
import { openWorkspace } from './workspace'

const settings = 'Open POS settings'

test.setTimeout(90_000)

async function missing(page: Page, title: string) {
  await expect(modal(page)).toContainText(title)
  await expect(modal(page).locator('input')).toHaveCount(0)
  await fits(page)
}

async function registerSite(page: Page) {
  await expect(page.getByText('Register the company', { exact: true })).toBeVisible()
  await button(page, 'Open General').click()
  await page.getByLabel('Registered legal name').fill(legalName)
  await choice(page, 'Company type').selectOption('private-limited')
  const steps = ['Review company', 'Confirm company', 'Review brand link', 'Confirm brand link', 'Add site']
  for (const name of steps) await button(page, name).click()
  const sites = page.getByRole('region', { name: 'Operating sites' })
  await sites.getByLabel('Site code').fill('CAF')
  await sites.getByLabel('Location').fill('Ground floor')
  await sites.getByLabel('State or union territory').selectOption('27')
  await sites.getByRole('checkbox', { name: 'Café service' }).check()
  for (const name of ['Review site', 'Confirm site']) await button(page, name).click()
  await expect(button(page, 'Add site')).toBeEnabled()
}

async function loseFirstReply(page: Page) {
  const attempts: string[] = []
  await page.route('**' + path, async route => {
    if (route.request().method() !== 'PUT') return route.continue()
    attempts.push(route.request().postDataJSON().id)
    if (attempts.length > 1) return route.continue()
    await expect(await route.fetch()).toBeOK()
    await route.abort()
  })
  return attempts
}

async function assignOutlet(page: Page, store: Store) {
  await button(page, 'Settings prompt').click()
  await page.screenshot({ path: test.info().outputPath('pos-panel.png') })
  await button(page, 'Set up sites').click()
  await expect(choice(page, 'Outlet site')).toHaveValue('')
  await button(page, 'Review sites').click()
  await expect(modal(page).getByRole('alert')).toContainText('Choose an outlet site')
  await choice(page, 'Outlet site').selectOption({ label: 'CAF · Ground floor' })
  await button(page, 'Review sites').click()
  await expect(modal(page)).toContainText('permanent')
  expect((await store.workforce.read()).mapping).toBeNull()
  const attempts = await loseFirstReply(page)
  await page.screenshot({ path: test.info().outputPath('pos-review.png') })
  await button(page, 'Confirm sites').click()
  await button(page, 'Retry approval').press('Enter')
  await expect(page.getByText('Outlet assigned', { exact: true })).toBeVisible()
  await page.screenshot({ path: test.info().outputPath('pos-assigned.png') })
  expect(attempts).toEqual([expect.any(String), attempts[0]])
  const [cafe] = await store.company.sites()
  expect((await store.workforce.read()).mapping).toEqual({ bakeryId: '', outletId: cafe.id })
}

async function verifyOnly(page: Page, counter: Counter) {
  await button(page, 'Point of sale').click()
  await openCart(page)
  await expect(modal(page)).toContainText('Nu’Ark · Read-only')
  expect(counter.reads()).toBe(0)
  await find(page, 'Member ID', 'NUARK-23A7K92P')
  await expect(modal(page)).toContainText('NUARK-•••92P')
  await button(page, 'Verify member').click()
  await expect(modal(page)).toContainText('Profile only. Member billing is unavailable.')
  await expect(button(page, 'Review discount')).toHaveCount(0)
  await button(page, 'End check').click()
  await expect(modal(page)).toBeHidden()
  expect(counter.reads()).toBe(2)
}

test('OB-03D-S S1–S4 · resolve an unassigned outlet, retry one approval and check a simulated profile', async ({ page, counter }) => {
  await page.route('**/api/checkout/member-setup', route => route.abort(), { times: 1 })
  await openCart(page)
  await button(page, 'Retry').click()
  await missing(page, 'Company setup required')
  await button(page, settings).click()
  await registerSite(page)
  await button(page, 'Point of sale').click()
  await ask(page, prompt)
  await missing(page, 'Outlet assignment required')
  await page.screenshot({ path: test.info().outputPath('pos-outlet-required.png') })
  await page.keyboard.press('Escape')
  await ask(page, 'Map outlet CAF')
  await button(page, 'Review sites').click()
  await button(page, 'Cancel').click()
  await ask(page, settings)
  await expect(page.getByText(legalName, { exact: true })).toBeVisible()
  await assignOutlet(page, counter.store)
  await verifyOnly(page, counter)
})

test('OB-03D-S S1–S3 · mobile settings remain Owner-only and Barista gets local help', async ({ page, counter }) => {
  const password = randomUUID()
  await counter.store.directory.save({ operationId: randomUUID(), revision: (await counter.store.directory.read()).revision,
    username: 'sam', active: true, role: 'cashier', password }, owner)
  await prepareSites(counter.store)
  await page.setViewportSize({ width: 375, height: 740 })
  await openWorkspace(page, 'Settings')
  await button(page, 'POS').click()
  await expect(button(page, 'Set up sites')).toBeVisible()
  await fits(page)
  await page.screenshot({ path: test.info().outputPath('pos-settings-mobile.png') })
  await switchToBarista(page, password)
  await openCart(page)
  await missing(page, 'Outlet assignment required')
  await expect(modal(page)).toContainText('Ask the Owner')
  await expect(button(page, settings)).toHaveCount(0)
  expect(counter.reads()).toBe(0)
})

test('OB-03D-S S2 · a tablet Owner sees the missing brand and a bakery-only site still needs an outlet', async ({ page, counter }) => {
  const { company } = counter.store
  const { id } = await company.create({
    id: randomUUID(), expected: null, legalName, companyType: 'private-limited',
  }, owner)
  await page.setViewportSize({ width: 820, height: 1000 })
  await openCart(page)
  await button(page, settings).press('Enter')
  await expect(page.getByText('Link the trading brand', { exact: true })).toBeVisible()
  await button(page, 'Open General').click()
  await button(page, 'Review brand link').click()
  await button(page, 'Confirm brand link').click()
  await expect(button(page, 'Add site')).toBeVisible()
  await company.addSite({ id: randomUUID(), companyId: id, stateCode: '27',
    code: 'BAK', location: 'Kitchen', activities: ['bakery'] }, owner)
  await button(page, 'POS').click()
  await expect(page.getByText('Add an outlet site', { exact: true })).toBeVisible()
  await expect(button(page, 'Set up sites')).toHaveCount(0)
  await fits(page)
  await button(page, 'Open General').click()
  await expect(button(page, 'Add site')).toBeInViewport()
  expect(counter.reads()).toBe(0)
})
