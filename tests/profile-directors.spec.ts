import { expect, test, type Page } from '@playwright/test'
import { button } from './batch-fixture'
import { askOwner, ownerPractice } from './company-fixture'
import { confirmProfile, field, openProfile, profile } from './profile-fixture'
import { prepareSites } from './sites-fixture'

async function appoint(page: Page, din: string, scope: string) {
  await field(page, 'DIN').fill(din)
  await field(page, 'Designation').fill('Director')
  await field(page, 'Appointment date').fill('2022-04-01')
  await field(page, 'Mobile number').fill('9876543210')
  await field(page, 'Email address').fill('office@example.org')
  await field(page, 'Authorised signatory').selectOption('yes')
  await field(page, 'Signing authority').fill(scope)
  await button(page, 'Review changes').press('Enter')
  await expect(profile(page)).toContainText(scope)
  await confirmProfile(page)
}

async function endTerm(page: Page) {
  await button(page, 'Edit Asha Rao').press('Enter')
  await expect(field(page, 'DIN')).toHaveValue('01234567')
  await field(page, 'Resignation date').fill('2023-06-15')
  await button(page, 'Review changes').press('Enter')
  await confirmProfile(page)
  await expect(button(page, 'Edit Asha Rao')).toBeVisible()
}

async function checkSignatories(page: Page) {
  await button(page, 'Show authorised signatories').press('Enter')
  await expect(profile(page)).toContainText('Kiran Shah')
  await expect(profile(page)).not.toContainText('Asha Rao')
  await page.reload()
  await askOwner(page, 'Show authorised signatories')
  await expect(profile(page)).toContainText('Kiran Shah')
  await expect(profile(page)).not.toContainText('Asha Rao')
  await button(page, 'All directors').press('Enter')
  await expect(profile(page)).toContainText('Asha Rao')
  await button(page, 'Edit Asha Rao').press('Enter')
  await expect(field(page, 'Resignation date')).toHaveValue('2023-06-15')
}

test('PRO-003 an ended term stays in history and drops out of current signatories', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 })
  await ownerPractice(page, async store => {
    await prepareSites(store)
    await askOwner(page, 'Add director Asha Rao')
    await expect(field(page, 'Full name')).toHaveValue('Asha Rao')
    await appoint(page, '01234567', 'Supplier agreements')
    await page.reload()
    await openProfile(page)
    await button(page, 'Directors and signatories').press('Enter')
    await button(page, 'Add director').press('Enter')
    await field(page, 'Full name').fill('Kiran Shah')
    await appoint(page, '12345678', 'Purchase orders')
    await expect(profile(page)).toContainText('Kiran Shah')
    await endTerm(page)
    await checkSignatories(page)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
    const state = await store.company.profile()
    expect(state.revision).toBe(3)
    expect(state.records).toHaveLength(2)
  })
})
