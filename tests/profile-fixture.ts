import { expect, type Page } from '@playwright/test'
import { button } from './batch-fixture'
import { openWorkspace } from './workspace'

export const profile = (page: Page) => page.getByRole('region', { name: 'Company profile', exact: true })
export const field = (page: Page, name: string) => profile(page).getByLabel(name, { exact: true })

export async function openProfile(page: Page) {
  await openWorkspace(page, 'Settings')
  await button(page, 'Company profile').press('Enter')
  await expect(profile(page)).toBeVisible()
}

export async function confirmProfile(page: Page) {
  await button(page, 'Confirm changes').press('Enter')
  await expect(profile(page)).toContainText('Profile saved')
}

export async function recoverProfile(page: Page) {
  const submitted: string[] = []
  await page.route('**/api/company/profile', async route => {
    if (route.request().method() !== 'PUT') return route.continue()
    submitted.push(route.request().postData()!)
    if (submitted.length > 1) return route.continue()
    expect((await route.fetch()).ok()).toBe(true)
    await route.abort()
  })
  await button(page, 'Confirm changes').click()
  await button(page, 'Retry save').click()
  await expect(profile(page)).toContainText('Profile saved')
  expect(submitted).toHaveLength(2)
  expect(submitted[0]).toBe(submitted[1])
}
