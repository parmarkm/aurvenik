import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import { button } from './batch-fixture'
import { askOwner, ownerPractice } from './company-fixture'
import { confirmProfile, field, openProfile, profile } from './profile-fixture'
import { prepareSites } from './sites-fixture'

const phone = '9876543210'
const contact = {
  'Alternate phone': '9123456780', WhatsApp: '9000000011',
  'Official email': 'hello@example.org', 'Accounts email': 'accounts@example.org', Website: 'https://example.org',
}

async function enterOffices(page: Page) {
  for (const [index, office] of ['Registered', 'Corporate', 'Correspondence'].entries()) {
    await field(page, office + ' street address').fill(`${index + 1} Market Road`)
    await field(page, office + ' city').fill('Pune')
    await field(page, office + ' district').fill('Pune')
    await field(page, office + ' state').fill('Maharashtra')
    await field(page, office + ' PIN').fill('41100' + (index + 1))
    await field(page, office + ' country').fill('India')
  }
}

async function compareReview(page: Page) {
  await askOwner(page, 'Set company phone to ' + phone)
  await expect(field(page, 'Primary phone')).toHaveValue(phone)
  for (const [label, value] of Object.entries(contact)) await field(page, label).fill(value)
  await enterOffices(page)
  await button(page, 'Review changes').press('Enter')
  const review = profile(page).locator('dd')
  await expect(review).toHaveCount(24)
  const proposed = await review.allTextContents()
  await button(page, 'Edit draft').press('Enter')
  await field(page, 'Primary phone').clear()
  await field(page, 'Primary phone').fill(phone)
  await button(page, 'Review changes').press('Enter')
  await expect(review).toHaveText(proposed)
}

async function checkAddresses(page: Page) {
  await openProfile(page)
  await expect(field(page, 'Abbreviation')).toHaveValue('EFP')
  await button(page, 'Addresses and contacts').press('Enter')
  await expect(field(page, 'Primary phone')).toHaveValue(phone)
  await askOwner(page, 'Show company contacts')
  await expect(field(page, 'Registered street address')).toHaveValue('1 Market Road')
  await expect(field(page, 'Corporate PIN')).toHaveValue('411002')
  await expect(field(page, 'Correspondence street address')).toHaveValue('3 Market Road')
  for (const [label, value] of Object.entries(contact)) await expect(field(page, label)).toHaveValue(value)
}

test('PRO-002 company contacts stay separate from the receipt and the original profile', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 })
  await ownerPractice(page, async store => {
    const { company } = await prepareSites(store)
    const prior = await store.company.saveProfile({
      id: randomUUID(), companyId: company.id, revision: 0, section: 'details',
      recordId: company.id, values: { abbreviation: 'EFP' },
    }, 'fixture-owner')
    const initial = await store.settings.read()
    await compareReview(page)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
    expect((await store.company.profile()).records).toEqual([prior])
    await confirmProfile(page)
    await page.reload()
    await checkAddresses(page)
    expect(await store.settings.read()).toEqual(initial)
  })
})
