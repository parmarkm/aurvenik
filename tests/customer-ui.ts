import { expect, type Page } from '@playwright/test'
import { button } from './batch-fixture'
import { field } from './employee-fixture'

export const number = '9876543210'
export const lookupConsent = 'Permission to look up this customer'
export const saveConsent = 'Permission to save these details'

export async function findCustomer(page: Page, phone = number) {
  await field(page, 'Phone number').fill(phone)
  await field(page, lookupConsent).check()
  await button(page, 'Find customer').click()
}

export async function review(page: Page) {
  await field(page, saveConsent).check()
  await button(page, 'Review profile').click()
  await expect(button(page, 'Save customer')).toBeVisible()
}

export async function saveCustomer(page: Page) {
  await review(page)
  await button(page, 'Save customer').click()
  await expect(button(page, 'Edit customer')).toBeVisible()
}

export async function interruptedSave(page: Page) {
  const attempts: string[] = []
  await page.route('**/api/customers', async route => {
    attempts.push(route.request().postDataJSON().operationId)
    if (attempts.length > 1) return route.continue()
    expect((await route.fetch()).ok()).toBe(true)
    await route.abort('connectionreset')
  })
  await button(page, 'Save customer').click()
  await button(page, 'Retry save').click()
  await expect(button(page, 'Edit customer')).toBeVisible()
  expect(attempts[0]).toBeTruthy()
  expect(attempts).toEqual([attempts[0], attempts[0]])
  await page.unroute('**/api/customers')
}

async function changeNumber(page: Page) {
  const purposes = ['Contact about orders', 'Marketing and offers', saveConsent]
  await field(page, 'Phone number').fill('+1 202 555 0123')
  for (const purpose of purposes) await field(page, purpose).check()
  await field(page, 'Phone number').fill(number)
  for (const purpose of purposes) await expect(field(page, purpose)).not.toBeChecked()
}

export async function mobileBilling(page: Page) {
  await field(page, 'Customer name').fill('Example Visitor')
  await changeNumber(page)
  await field(page, 'Birthday (optional)').fill('02-30')
  await field(page, 'Anniversary (optional)').fill('10-01')
  await field(page, 'Email (optional)').fill('visitor@example.invalid')
  await field(page, 'Include business billing details').check()
  await field(page, 'Business name').fill('Example Foods')
  await field(page, 'Billing address').fill('Demo Lane')
  await page.getByRole('combobox', { name: 'Billing state or territory' }).selectOption('27')
  await field(page, 'PIN code').fill('400001')
  await field(page, 'GSTIN (optional)').fill('27ABCDE1234F1Z0')
  await field(page, 'Contact about orders').check()
  await field(page, 'Marketing and offers').check()
  await field(page, saveConsent).check()
  await button(page, 'Review profile').click()
  await expect(page.getByRole('alert')).toContainText('MM-DD')
  await field(page, 'Birthday (optional)').fill('02-29')
  await expectCustomerFits(page)
  await saveCustomer(page)
}

export async function expectCustomerFits(page: Page) {
  const modal = page.getByRole('dialog', { name: 'Customer' })
  await expect(modal).toBeVisible()
  expect(await modal.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true)
}
