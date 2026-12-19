import { expect, test, type Page } from '@playwright/test'
import { askOwner, createCompany, legalName, ownerPractice } from './company-fixture'
import { button } from './batch-fixture'
import { openWorkspace } from './workspace'

const name = (page: Page) => page.getByLabel('Registered legal name')
const type = (page: Page) => page.getByRole('combobox', { name: 'Company type' })

async function editableReview(page: Page) {
  await askOwner(page, 'Set the legal company to Example or Another')
  await expect(name(page)).toHaveValue('')
  await askOwner(page, 'Set the legal company name to ' + legalName)
  await expect(name(page)).toHaveValue(legalName)
  await expect(type(page)).toHaveValue('')
  await expect(button(page, 'Review company')).toBeDisabled()
  await type(page).selectOption('private-limited')
  await button(page, 'Review company').click()
  await expect(button(page, 'Confirm company')).toBeEnabled()
  await name(page).fill('Correction')
  await expect(button(page, 'Confirm company')).toHaveCount(0)
  await button(page, 'Cancel').click()
  await expect(name(page)).toHaveValue('')
  await page.getByLabel('Settings instructions').fill(createCompany)
  await button(page, 'Preview').click()
  await expect(name(page)).toHaveValue(legalName)
}

async function lostReply(page: Page) {
  const submitted: string[] = []
  await page.route('**/api/company', async route => {
    if (route.request().method() !== 'PUT') return route.continue()
    submitted.push(route.request().postData()!)
    if (submitted.length > 1) return route.continue()
    expect((await route.fetch()).ok()).toBe(true)
    await route.abort()
  })
  await button(page, 'Confirm company').click()
  await expect(button(page, 'Retry company')).toBeEnabled()
  await expect(name(page)).toBeDisabled()
  await button(page, 'Retry company').click()
  await expect(page.getByText(legalName, { exact: true })).toBeVisible()
  expect(submitted).toHaveLength(2)
  expect(submitted[0]).toBe(submitted[1])
}

async function manualReview(page: Page) {
  await openWorkspace(page, 'Settings')
  await name(page).fill('  ' + legalName + '  ')
  await type(page).selectOption('private-limited')
}

for (const prompt of [false, true]) {
  test(`Owner creates one company by ${prompt ? 'prompt' : 'keyboard'} without changing receipts`, async ({ page }) => {
    const width = prompt ? 320 : 1280
    await page.setViewportSize({ width, height: 800 })
    await ownerPractice(page, async store => {
      if (prompt) await editableReview(page)
      else await manualReview(page)
      await button(page, 'Review company').press('Enter')
      await expect(page.getByText(/Receipts will still show Aurvenik/)).toBeVisible()
      expect(await store.company.read()).toBeNull()
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
      if (prompt) await lostReply(page)
      else await button(page, 'Confirm company').press('Enter')
      await expect(page.getByText(legalName, { exact: true })).toBeVisible()
      await page.reload()
      await openWorkspace(page, 'Settings')
      await expect(name(page)).toHaveCount(0)
      await expect(page.getByText(legalName, { exact: true })).toBeVisible()
      expect(await store.company.read()).toMatchObject({ legalName, companyType: 'private-limited' })
      expect(await store.settings.read()).toEqual({})
      expect((await store.activity.read({ search: 'Legal company' })).events).toHaveLength(1)
    })
  })
}
