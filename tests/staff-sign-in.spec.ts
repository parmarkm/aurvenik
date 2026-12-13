import { expect, test } from '@playwright/test'
import { defaultSettings } from '../shared/settings'
import { catalog } from '../shared/catalog'

test('a chef signs in to Batches, then signs out', async ({ page }) => {
  await page.route('**/staff/session', route => route.fulfill({ json: { required: true } }))
  await page.route('**/staff/sign-in', route => {
    expect(route.request().postDataJSON().username).toBe('baker')
    return route.fulfill({ json: { required: true, user: { username: 'baker', role: 'chef' } } })
  })
  await page.route('**/staff/sign-out', route => route.fulfill({ json: { required: true } }))
  await page.route('**/api/menu', route => route.fulfill({
    json: { revision: 0, products: catalog.map(product => ({ ...product, active: true })) },
  }))
  await page.route('**/api/settings', route => route.fulfill({ json: defaultSettings }))
  await page.route('**/api/batches', route => route.fulfill({ json: { today: '2026-12-13', plans: [] } }))
  await page.route('**/api/recipes', route => route.fulfill({ json: [] }))
  await page.goto('/')
  await page.getByLabel('Username').fill('baker')
  await page.getByLabel('Password').fill('example-only-password')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Batches', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Point of sale', exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Sign out', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Staff sign-in' })).toBeVisible()
})
