import { expect, type Page } from '@playwright/test'
import { button } from './batch-fixture'
import { askOwner } from './company-fixture'
import { field } from './employee-fixture'

export const number = '9876543210'
export const lookupConsent = 'Permission to look up this customer'
export const saveConsent = 'Permission to save these details'

export async function acknowledgeNotice(page: Page) {
  await field(page, 'I shared this notice with an adult acting for themselves').check()
  await button(page, 'Continue to customer').click()
}

export async function disclose(page: Page, purpose: 'edit' | 'history') {
  const action = { edit: 'Review profile details', history: 'Show order history' }
  await expect(button(page, action[purpose])).toBeDisabled()
  const what = purpose === 'history' ? 'show order history' : 'review profile details'
  await field(page, 'Permission to ' + what).check()
  await button(page, action[purpose]).click()
}

export async function linkCustomer(page: Page) {
  await expect(button(page, 'Link to order')).toBeDisabled()
  await field(page, 'Permission to link this order to the customer’s history').check()
  await button(page, 'Link to order').click()
}

export async function addExample(page: Page) {
  await askOwner(page, 'Add a customer')
  await acknowledgeNotice(page)
  await field(page, 'Customer name').fill('Example Visitor')
  await field(page, 'Phone number').fill(number)
  await saveCustomer(page)
}

export async function collide(page: Page) {
  await askOwner(page, 'Add a customer')
  await acknowledgeNotice(page)
  await field(page, 'Phone number').fill('+91 98765 43210')
  await field(page, 'Customer name').fill('Another visitor')
  await review(page)
  await button(page, 'Save customer').click()
  await expect(page.getByRole('alert')).toContainText('already uses this number')
  await button(page, 'Find customer again').click()
}

export async function findCustomer(page: Page, phone = number) {
  await acknowledgeNotice(page)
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
  await review(page)
  await expect(page.getByText('GSTIN 27ABCDE1234F1Z0')).toBeVisible()
  await button(page, 'Save customer').click()
  await expect(button(page, 'Edit customer')).toBeVisible()
}

export async function expectCustomerFits(page: Page) {
  const modal = page.getByRole('dialog', { name: 'Customer' })
  await expect(modal).toBeVisible()
  expect(await modal.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true)
}

export async function withdrawMarketing(page: Page) {
  const calls: string[] = []
  const track = (request: import('@playwright/test').Request) => {
    if (request.url().includes('/api/customers/') && request.method() === 'POST') calls.push(new URL(request.url()).pathname)
  }
  page.on('request', track)
  await askOwner(page, 'Review customer permissions')
  await findCustomer(page)
  await field(page, 'Marketing and offers').uncheck()
  await field(page, saveConsent).check()
  await button(page, 'Review permissions').click()
  const sent = page.waitForRequest('**/api/customers/permissions')
  await button(page, 'Save permissions').click()
  expect((await sent).postDataJSON()).toStrictEqual({
    id: expect.any(String), revision: 1, operationId: expect.any(String),
    notice: 'DPDP-1', adult: true, consent: true, contact: true, campaign: false,
  })
  await expect(button(page, 'Edit customer')).toBeVisible()
  page.off('request', track)
  expect(calls).toEqual(['/api/customers/lookup', '/api/customers/permissions'])
}
