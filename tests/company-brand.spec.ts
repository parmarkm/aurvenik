import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import { button } from './batch-fixture'
import { askOwner, legalName, ownerPractice } from './company-fixture'
import { openWorkspace } from './workspace'

const original = 'Nu’Ark'
const renamed = 'Auregrain Café'
const brand = (page: Page) => page.getByRole('region', { name: 'Trading brand' })

async function changeBusinessName(page: Page, name: string) {
  await page.getByLabel('Business name').fill(name)
  await expect(button(page, 'Save changes')).toBeEnabled()
  await expect(button(page, 'Confirm brand link')).toHaveCount(0)
  await expect(brand(page).locator('button:enabled').filter({ hasText: 'Review brand link' })).toHaveCount(0)
  await button(page, 'Save changes').click()
  await expect(page.getByText('Changes saved', { exact: true })).toBeVisible()
}

async function recoverLink(page: Page) {
  const submissions: string[] = []
  await page.route('**/api/company/brand', async route => {
    if (route.request().method() !== 'PUT') return route.continue()
    submissions.push(route.request().postData()!)
    if (submissions.length > 1) return route.continue()
    expect((await route.fetch()).ok()).toBe(true)
    await route.abort()
  })
  await button(page, 'Confirm brand link').click()
  await confirmLink(page, 'Retry brand link')
  await expect(button(page, 'Retry brand link')).toBeHidden()
  expect(submissions).toHaveLength(2)
  expect(submissions[1]).toEqual(submissions[0])
}

async function confirmLink(page: Page, name: string) {
  const saved = page.waitForResponse(response =>
    response.url().endsWith('/api/company/brand') && response.request().method() === 'PUT')
  await button(page, name).press('Enter')
  expect((await saved).ok()).toBe(true)
}

async function verifyReview(page: Page, width: number) {
  await expect(button(page, 'Confirm brand link')).toBeEnabled()
  await expect(brand(page)).toContainText(original)
  await expect(brand(page)).toContainText(legalName)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
}

async function verifyRenamed(page: Page) {
  await changeBusinessName(page, renamed)
  await page.reload()
  await askOwner(page, 'Show which company runs this café')
  await expect(brand(page)).toContainText(renamed)
  await expect(brand(page)).toContainText(original)
  await expect(button(page, 'Confirm brand link')).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'Legal company' })).toContainText(legalName)
}

async function cancelFirstReview(page: Page, width: number) {
  await openWorkspace(page, 'Settings')
  await expect(brand(page)).toBeVisible()
  await changeBusinessName(page, original)
  await button(page, 'Review brand link').press('Enter')
  await verifyReview(page, width)
  await button(page, 'Cancel link').click()
}

for (const prompt of [false, true]) {
  test('ORG-002 preserves the linked name after renaming via ' + (prompt ? 'prompt review' : 'keyboard'), async ({ page }) => {
    const width = prompt ? 320 : 1280
    await page.setViewportSize({ width, height: 800 })
    await ownerPractice(page, async store => {
      const input = { id: randomUUID(), expected: null, legalName, companyType: 'private-limited' } as const
      const company = await store.company.create(input, 'fixture-owner')
      await cancelFirstReview(page, width)
      expect(await store.company.brand()).toBeNull()
      if (prompt) await askOwner(page, 'Link the current trading brand to my company')
      else await button(page, 'Review brand link').press('Enter')
      await verifyReview(page, width)
      if (prompt) await recoverLink(page)
      else await confirmLink(page, 'Confirm brand link')
      await expect(button(page, 'Confirm brand link')).toBeHidden()
      const link = await store.company.brand()
      expect(link).toMatchObject({ companyId: company.id, nameAtLink: original, currentName: original })
      await verifyRenamed(page)
      expect(await store.company.brand()).toEqual({ ...link, currentName: renamed })
      expect(await store.company.read()).toEqual(company)
    })
  })
}
