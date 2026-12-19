import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import { preparePracticeStock } from '../server/store/practiceStock'
import type { openStore } from '../server/store'
import { button } from './batch-fixture'
import { askOwner, legalName, ownerPractice } from './company-fixture'
import { openWorkspace } from './workspace'

const sites = (page: Page) => page.getByRole('region', { name: 'Operating sites' })
const code = (page: Page) => sites(page).getByLabel('Site code')
const location = (page: Page) => sites(page).getByLabel('Location')
const state = (page: Page) => sites(page).getByLabel('State or union territory')
const bakery = 'Bakery production'
const cafe = 'Café service'

async function draftSite(page: Page, site: string, activities: string[]) {
  await button(page, 'Add site').press('Enter')
  await code(page).fill(site)
  await location(page).fill('Basement')
  await state(page).selectOption('27')
  for (const name of activities) await sites(page).getByRole('checkbox', { name }).check()
}

async function cancelIncompleteSite(page: Page) {
  await openWorkspace(page, 'Settings')
  await button(page, 'Add site').press('Enter')
  await code(page).fill('TMP')
  await expect(button(page, 'Review site')).toBeDisabled()
  await button(page, 'Cancel site').click()
}

async function reviewBakery(page: Page, prompt: boolean) {
  if (prompt) await askOwner(page, 'Add site BAK at Basement in Maharashtra for bakery production')
  else await draftSite(page, 'BAK', [bakery])
  await expect(code(page)).toHaveValue('BAK')
  await expect(location(page)).toHaveValue('Basement')
  await expect(state(page)).toHaveValue('27')
  await expect(sites(page).getByRole('checkbox', { name: bakery })).toBeChecked()
  await expect(sites(page).getByRole('checkbox', { name: cafe })).not.toBeChecked()
  await button(page, 'Review site').press('Enter')
  await expect(button(page, 'Confirm site')).toBeEnabled()
  await location(page).fill('Incorrect location')
  await expect(button(page, 'Confirm site')).toHaveCount(0)
  await location(page).fill('Basement')
  await button(page, 'Review site').press('Enter')
}

async function saveSite(page: Page, action = 'Confirm site') {
  const saved = page.waitForResponse(response =>
    response.url().endsWith('/api/company/sites') && response.request().method() === 'PUT')
  await button(page, action).press('Enter')
  expect((await saved).ok()).toBe(true)
  await expect(button(page, 'Add site')).toBeEnabled()
}

async function loseSiteReply(page: Page) {
  const submissions: string[] = []
  await page.route('**/api/company/sites', async route => {
    if (route.request().method() !== 'PUT') return route.continue()
    submissions.push(route.request().postData()!)
    if (submissions.length > 1) return route.continue()
    expect((await route.fetch()).ok()).toBe(true)
    await route.abort()
  })
  await button(page, 'Confirm site').click()
  await saveSite(page, 'Retry site')
  expect(submissions).toHaveLength(2)
  expect(submissions[1]).toBe(submissions[0])
}

async function reopenSites(page: Page, width: number) {
  await page.reload()
  await openWorkspace(page, 'Settings')
  for (const value of ['BAK', 'CAF', 'Basement', 'Maharashtra', bakery, cafe, 'Retail']) {
    await expect(sites(page)).toContainText(value)
  }
  await expect(sites(page)).not.toContainText(/TMP|Incorrect location/)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
}

type Store = Awaited<ReturnType<typeof openStore>>

async function prepareBrand(store: Store) {
  const input = { id: randomUUID(), expected: null, legalName, companyType: 'private-limited' } as const
  const company = await store.company.create(input, 'fixture-owner')
  await store.company.linkBrand({ id: randomUUID(), companyId: company.id, name: 'Aurvenik' }, 'fixture-owner')
  await preparePracticeStock(store)
}

async function verifySites(store: Store, page: Page, width: number) {
  const saved = await store.company.sites()
  expect(saved).toMatchObject([
    { code: 'BAK', location: 'Basement', stateCode: '27', activities: ['bakery'] },
    { code: 'CAF', location: 'Basement', stateCode: '27', activities: ['cafe', 'retail'] },
  ])
  expect(saved[0].id).not.toEqual(saved[1].id)
  await reopenSites(page, width)
  expect(await store.company.sites()).toEqual(saved)
}

for (const prompt of [false, true]) {
  test('ORG-003 records distinct bakery and café sites by ' + (prompt ? 'prompt' : 'keyboard'), async ({ page }) => {
    const width = prompt ? 320 : 1280
    await page.setViewportSize({ width, height: 830 })
    await ownerPractice(page, async store => {
      await prepareBrand(store)
      const before = (await store.batches.read()).plans
      expect(before).toHaveLength(1)
      await cancelIncompleteSite(page)
      await reviewBakery(page, prompt)
      expect(await store.company.sites()).toEqual([])
      if (prompt) await loseSiteReply(page)
      else await saveSite(page)
      await draftSite(page, 'CAF', [cafe, 'Retail'])
      await button(page, 'Review site').press('Enter')
      await saveSite(page)
      await verifySites(store, page, width)
      expect((await store.batches.read()).plans).toEqual(before)
    })
  })
}
