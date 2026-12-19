import { expect, test, type Page } from '@playwright/test'
import { button } from './batch-fixture'
import { askOwner, legalName, ownerPractice } from './company-fixture'
import { confirmProfile, field, openProfile, profile, recoverProfile } from './profile-fixture'
import { prepareSites } from './sites-fixture'

const details = {
  abbreviation: 'EFP', cin: 'U15400MH2021PTC123456', pan: 'AAACE1234F', tan: 'MUME12345A',
  incorporationDate: '2021-07-19', nature: 'Bakery and café', yearStart: '04',
}

test('PRO-001 requires a legal company before saving private details', async ({ page }) => {
  await ownerPractice(page, async store => {
    await openProfile(page)
    await expect(profile(page)).toContainText('Record the legal company in General first.')
    await expect(button(page, 'Review changes')).toHaveCount(0)
    expect((await store.company.profile()).records).toEqual([])
  })
})

async function startProfile(page: Page, prompt: boolean) {
  if (prompt) await askOwner(page, 'Show company profile')
  else await openProfile(page)
  await expect(profile(page)).toContainText(legalName)
  await expect(profile(page)).toContainText('Aurvenik')
  await field(page, 'Abbreviation').fill('Discard')
  await button(page, 'Review changes').press('Enter')
  await button(page, 'Cancel').click()
  await expect(field(page, 'Abbreviation')).toHaveValue('')
  if (prompt) await askOwner(page, 'Set company abbreviation to EFP')
  else await field(page, 'Abbreviation').fill(details.abbreviation)
  await expect(field(page, 'Abbreviation')).toHaveValue(details.abbreviation)
}

async function reviewDetails(page: Page) {
  await field(page, 'CIN').fill(details.cin)
  await field(page, 'PAN').fill(details.pan)
  await field(page, 'TAN').fill(details.tan)
  await field(page, 'Incorporation date').fill(details.incorporationDate)
  await field(page, 'Nature of business').fill('Bakery')
  await field(page, 'Financial year starts').selectOption(details.yearStart)
  await button(page, 'Review changes').press('Enter')
  await button(page, 'Edit draft').press('Enter')
  await expect(button(page, 'Confirm changes')).toHaveCount(0)
  await field(page, 'Nature of business').fill(details.nature)
  await button(page, 'Review changes').press('Enter')
  await expect(button(page, 'Confirm changes')).toBeEnabled()
}

for (const prompt of [false, true]) {
  test('PRO-001 Owner reviews company details via ' + (prompt ? 'prompt' : 'keyboard'), async ({ page }) => {
    const width = prompt ? 320 : 1280
    await page.setViewportSize({ width, height: 800 })
    await ownerPractice(page, async store => {
      const { company } = await prepareSites(store)
      const initial = await store.settings.read()
      await startProfile(page, prompt)
      await reviewDetails(page)
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
      expect((await store.company.profile()).records).toEqual([])
      if (prompt) await recoverProfile(page)
      else await confirmProfile(page)
      await page.reload()
      await askOwner(page, 'Show company profile')
      await expect(field(page, 'CIN')).toHaveValue(details.cin)
      await expect(field(page, 'Abbreviation')).toHaveValue(details.abbreviation)
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
      expect(await store.company.profile()).toMatchObject({
        company, revision: 1, records: [{ section: 'details', values: details }],
      })
      expect(await store.settings.read()).toEqual(initial)
    })
  })
}
