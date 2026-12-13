import { expect, test } from '@playwright/test'
import { defaultSettings } from '../shared/settings'

test('a failed save keeps the draft and lets the operator cancel navigation', async ({ page }) => {
  const general = { ...defaultSettings.general, businessName: 'Old bakery' }
  await page.route('**/api/settings', route => route.fulfill({ json: { ...defaultSettings, general } }))
  await page.route('**/api/settings/general', route => route.abort())
  await page.goto('/')
  await page.getByRole('button', { name: 'Settings' }).click()
  const name = page.getByLabel('Business name')
  await name.fill('New bakery')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByRole('alert')).toContainText('Could not save')
  await expect(name).toHaveValue('New bakery')

  const receipts = page.getByRole('button', { name: 'Receipts' })
  page.once('dialog', dialog => dialog.dismiss())
  await receipts.click()
  await expect(name).toHaveValue('New bakery')
  page.once('dialog', dialog => dialog.accept())
  await receipts.click()
  await expect(page.getByRole('heading', { name: general.businessName })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Save changes' })).toBeDisabled()
})

test('settings can be reloaded after a connection failure without overwriting the saved values', async ({ page }) => {
  const general = { ...defaultSettings.general, businessName: 'Stored bakery' }
  await page.route('**/api/settings', route => route.fulfill({ json: { ...defaultSettings, general } }))
  await page.route('**/api/settings', route => route.abort(), { times: 1 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Settings' }).click()
  await expect(page.getByRole('alert')).toContainText('Unable to load settings')
  await expect(page.getByLabel('Business name')).toHaveCount(0)
  await page.getByRole('button', { name: 'Retry' }).click()
  await expect(page.getByLabel('Business name')).toHaveValue('Stored bakery')
})
