import { expect, test, type Page } from '@playwright/test'
import { button } from './batch-fixture'
import { askOwner, ownerPractice } from './company-fixture'
import { prepareSites } from './sites-fixture'
import { openWorkspace } from './workspace'

const gstin = '27ABCDE1234F1Z5'
const from = '2026-04-01'
const through = '2027-03-31'
const prompt = 'Record site BAK as registered with GSTIN ' + gstin + ' from ' + from + ' through ' + through
const region = (page: Page) => page.getByRole('region', { name: 'Registrations' })
const site = (page: Page) => region(page).getByLabel('Operating site')
const status = (page: Page) => region(page).getByLabel('Registration status')
const identifier = (page: Page) => region(page).getByLabel('GSTIN')
const start = (page: Page) => region(page).getByLabel('From date')
const end = (page: Page) => region(page).getByLabel('Through date')

async function draftRegistration(page: Page, siteId: string) {
  await button(page, 'Add registration').press('Enter')
  await site(page).selectOption(siteId)
  await status(page).selectOption('registered')
  await start(page).fill(from)
  await end(page).fill(through)
  await expect(button(page, 'Review registration')).toBeDisabled()
  await identifier(page).fill(gstin)
}

async function reviewBakery(page: Page, siteId: string, usePrompt: boolean) {
  await openWorkspace(page, 'Settings')
  await draftRegistration(page, siteId)
  await button(page, 'Cancel registration').click()
  if (usePrompt) await askOwner(page, prompt)
  else await draftRegistration(page, siteId)
  await expect(site(page)).toHaveValue(siteId)
  await expect(status(page)).toHaveValue('registered')
  await expect(identifier(page)).toHaveValue(gstin)
  await expect(start(page)).toHaveValue(from)
  await expect(end(page)).toHaveValue(through)
  await button(page, 'Review registration').press('Enter')
  await expect(button(page, 'Confirm registration')).toBeEnabled()
  await end(page).fill('2026-03-31')
  await expect(button(page, 'Confirm registration')).toHaveCount(0)
  await expect(button(page, 'Review registration')).toBeDisabled()
  await end(page).fill(through)
  await button(page, 'Review registration').press('Enter')
}

async function saveRegistration(page: Page, action = 'Confirm registration') {
  const saved = page.waitForResponse(response =>
    response.url().endsWith('/api/company/registrations') && response.request().method() === 'PUT')
  await button(page, action).press('Enter')
  expect((await saved).ok()).toBe(true)
  await expect(button(page, 'Add registration')).toBeEnabled()
}

async function loseReply(page: Page) {
  const submissions: string[] = []
  await page.route('**/api/company/registrations', async route => {
    if (route.request().method() !== 'PUT') return route.continue()
    submissions.push(route.request().postData()!)
    if (submissions.length > 1) return route.continue()
    expect((await route.fetch()).ok()).toBe(true)
    await route.abort()
  })
  await button(page, 'Confirm registration').click()
  await saveRegistration(page, 'Retry registration')
  expect(submissions).toHaveLength(2)
  expect(submissions[1]).toBe(submissions[0])
}

async function reopenRegistrations(page: Page, width: number) {
  await page.reload()
  await openWorkspace(page, 'Settings')
  for (const value of ['BAK', 'CAF', gstin, from, through]) {
    await expect(region(page)).toContainText(value)
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
}

for (const usePrompt of [false, true]) {
  test('ORG-004 shares a GSTIN across two sites by ' + (usePrompt ? 'prompt' : 'keyboard'), async ({ page }) => {
    const width = usePrompt ? 320 : 1280
    await page.setViewportSize({ width, height: 830 })
    await ownerPractice(page, async store => {
      const { company, bakery, cafe } = await prepareSites(store)
      await reviewBakery(page, bakery.id, usePrompt)
      expect(await store.company.registrations()).toEqual([])
      if (usePrompt) await loseReply(page)
      else await saveRegistration(page)
      await draftRegistration(page, cafe.id)
      await button(page, 'Review registration').press('Enter')
      await saveRegistration(page)
      const saved = await store.company.registrations()
      expect(saved).toHaveLength(2)
      expect(saved[0].id).not.toEqual(saved[1].id)
      for (const siteId of [bakery.id, cafe.id]) {
        expect(saved).toContainEqual(expect.objectContaining({ siteId, status: 'registered', gstin, from, through }))
      }
      await reopenRegistrations(page, width)
      expect(await store.company.registrations()).toEqual(saved)
      expect(await store.company.read()).toEqual(company)
    })
  })
}

test('ORG-004 makes unknown dates distinct from reviewed unregistered periods', async ({ page }) => {
  await ownerPractice(page, async store => {
    await prepareSites(store)
    await askOwner(page, 'Record site BAK as unregistered from 2026-04-01 through 2027-03-31')
    await button(page, 'Review registration').click()
    await saveRegistration(page)
    const day = region(page).getByLabel('Status on')
    for (const date of [from, through]) {
      await day.fill(date)
      await expect(region(page)).toContainText('BAK · Unregistered')
      await expect(region(page)).toContainText('CAF · Unknown')
    }
    await day.fill('2027-04-01')
    await expect(region(page)).toContainText('BAK · Unknown')
    await askOwner(page, prompt)
    await expect(region(page).getByRole('alert')).toContainText('overlap')
    await expect(button(page, 'Review registration')).toBeDisabled()
    expect(await store.company.registrations()).toHaveLength(1)
  })
})
