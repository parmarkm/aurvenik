import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import { button } from './batch-fixture'
import { askOwner, ownerPractice } from './company-fixture'
import { confirmProfile, field, openProfile, profile } from './profile-fixture'
import { prepareSites } from './sites-fixture'

const gstin = '27ABCDE1234F1Z5'
const licence = '12345678901234'

async function reviewSites(page: Page) {
  await askOwner(page, 'Which GSTIN applies to the bakery?')
  await expect(profile(page)).toContainText(gstin)
  await expect(profile(page)).toContainText('BAK')
  await expect(profile(page)).not.toContainText('CAF')
  await askOwner(page, 'Show all company registrations')
  await expect(profile(page)).toContainText('BAK')
  await expect(profile(page)).toContainText('CAF')
  await expect(button(page, 'Add registration')).toBeEnabled()
  await expect(button(page, 'Add licence')).toBeEnabled()
}

async function registerLicence(page: Page, site: string, through: string) {
  await askOwner(page, 'Add FSSAI licence')
  await expect(field(page, 'Licence type').locator('option:checked')).toHaveText('FSSAI')
  await field(page, 'Registration number').fill(licence)
  await field(page, 'Operating site').selectOption(site)
  await field(page, 'Valid from').fill('2022-03-01')
  await field(page, 'Valid through').fill(through)
  await button(page, 'Review changes').press('Enter')
  await expect(profile(page)).toContainText(licence)
  await confirmProfile(page)
}

async function reviewExpiry(page: Page, through: string) {
  await page.reload()
  await openProfile(page)
  await button(page, 'Tax and licences').press('Enter')
  await button(page, 'Expiring in 60 days').press('Enter')
  await expect(profile(page)).toContainText(licence)
  await expect(profile(page)).toContainText(through)
  await page.reload()
  await askOwner(page, 'Which licences are expiring in the next 60 days?')
  await expect(profile(page)).toContainText(licence)
  await expect(profile(page)).toContainText(through)
  await askOwner(page, 'Identify missing statutory information in our company profile')
  await expect(profile(page)).toContainText('CIN')
}

test('PRO-004 shows site GSTINs, licence expiry and gaps without rewriting GST records', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 })
  await ownerPractice(page, async store => {
    const { bakery, cafe } = await prepareSites(store)
    for (const site of [bakery, cafe]) {
      await store.company.recordRegistration({
        id: randomUUID(), siteId: site.id, status: 'registered', gstin, from: '2020-01-01', through: '2099-12-31',
      }, 'fixture-owner')
    }
    const before = await store.company.registrations()
    const tomorrow = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' }).format(Date.now() + 86_400_000)
    await reviewSites(page)
    await registerLicence(page, bakery.id, tomorrow)
    await reviewExpiry(page, tomorrow)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
    expect(await store.company.registrations()).toEqual(before)
    expect((await store.company.profile()).revision).toBe(1)
  })
})

test('PRO-004 entering GSTIN in the profile updates the existing General registration history once', async ({ page }) => {
  await ownerPractice(page, async store => {
    const { bakery } = await prepareSites(store)
    await openProfile(page)
    await button(page, 'Tax and licences').click()
    await button(page, 'Add registration').click()
    const pane = profile(page)
    await pane.getByLabel('Operating site').selectOption(bakery.id)
    await pane.getByLabel('Registration status').selectOption('registered')
    await pane.getByLabel('GSTIN', { exact: true }).fill(gstin)
    await pane.getByLabel('From date').fill('2020-01-01')
    await pane.getByLabel('Through date').fill('2099-12-31')
    await button(page, 'Review registration').click()
    await button(page, 'Confirm registration').click()
    await expect(button(page, 'Add registration')).toBeVisible()
    await button(page, 'General').click()
    await expect(page.getByRole('region', { name: 'Registrations' })).toContainText(gstin)
    expect(await store.company.registrations()).toHaveLength(1)
    expect((await store.company.profile()).records).toEqual([])
  })
})
