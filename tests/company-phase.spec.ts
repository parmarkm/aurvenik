import { stockCoffee } from './cleared-sale'
import { expect, test, type Page } from '@playwright/test'
import { button } from './batch-fixture'
import { askOwner, createCompany, legalName, ownerPractice } from './company-fixture'
import { openWorkspace } from './workspace'

async function companyAndBrand(page: Page) {
  await openWorkspace(page, 'Settings')
  await page.getByLabel('Business name').fill('Nu’Ark Practice')
  await button(page, 'Save changes').click()
  await expect(page.getByText('Changes saved', { exact: true })).toBeVisible()
  await askOwner(page, createCompany)
  await button(page, 'Review company').click()
  await button(page, 'Confirm company').click()
  await expect(button(page, 'Review brand link')).toBeEnabled()
  await askOwner(page, 'Link the current trading brand to my company')
  await button(page, 'Confirm brand link').click()
  await expect(button(page, 'Add site')).toBeEnabled()
}

async function sitesAndPeriods(page: Page) {
  for (const request of ['BAK at Basement in Maharashtra for bakery production',
    'CAF at Ground floor in Maharashtra for café service and retail']) {
    await askOwner(page, 'Add site ' + request)
    await button(page, 'Review site').click()
    await button(page, 'Confirm site').click()
    await expect(button(page, 'Add site')).toBeEnabled()
  }
  for (const site of ['BAK', 'CAF']) {
    await askOwner(page, `Record site ${site} as registered with GSTIN 27ABCDE1234F1Z5 from 2020-01-01 through 2099-12-31`)
    await button(page, 'Review registration').click()
    await button(page, 'Confirm registration').click()
    await expect(button(page, 'Add registration')).toBeEnabled()
  }
}

test('P01 Owner reviews existing sales through one complete setup with inference offline', async ({ page }) => {
  await ownerPractice(page, async store => {
    await stockCoffee(store, 1)
    await button(page, 'Add Cappuccino').click()
    await button(page, 'Charge').click()
    await button(page, 'Confirm cash').click()
    await button(page, 'New order').click()
    const before = await store.today()
    await companyAndBrand(page)
    await sitesAndPeriods(page)
    await askOwner(page, 'Preview existing record mapping')
    const panel = page.getByRole('region', { name: 'Record mapping' })
    await expect(panel).toContainText('Receipt #1')
    await expect(panel).toBeInViewport()
    await expect(panel).toContainText(legalName)
    await expect(panel).toContainText('CAF')
    await expect(panel).toContainText('₹120')
    expect(await store.today()).toEqual(before)
    expect(await store.company.sites()).toHaveLength(2)
    expect(await store.company.registrations()).toHaveLength(2)
  })
})
