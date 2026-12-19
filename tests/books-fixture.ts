import { expect, type Page } from '@playwright/test'
import { button } from './batch-fixture'

export const bookField = (page: Page, name: string) => page.getByLabel(name, { exact: true })

export async function fillAccount(page: Page, code: string, name: string, category: string) {
  await button(page, 'Add account').press('Enter')
  await bookField(page, 'Account code').fill(code)
  await bookField(page, 'Account name').fill(name)
  await bookField(page, 'Account class').selectOption(category)
}

function saved(page: Page) {
  return expect(page.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible()
}

export async function confirmBook(page: Page) {
  await button(page, 'Confirm changes').press('Enter')
  await saved(page)
}

export async function recoverBook(page: Page) {
  const attempts: string[] = []
  const endpoint = '**/api/company/books'
  await page.route(endpoint, async route => {
    if (route.request().method() !== 'PUT') return route.continue()
    attempts.push(route.request().postData()!)
    if (attempts.length > 1) return route.continue()
    expect((await route.fetch()).ok()).toBe(true)
    await route.abort()
  })
  await button(page, 'Confirm changes').click()
  await button(page, 'Retry save').click()
  await saved(page)
  await page.unroute(endpoint)
  expect(attempts).toHaveLength(2)
  expect(attempts[1]).toBe(attempts[0])
}
