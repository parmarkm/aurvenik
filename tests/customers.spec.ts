import { expect, test, type Page } from '@playwright/test'
import { button } from './batch-fixture'
import { askOwner } from './company-fixture'
import { employeePractice, field } from './employee-fixture'
import {
  acknowledgeNotice, addExample, collide, disclose, expectCustomerFits, findCustomer, interruptedSave, linkCustomer, lookupConsent,
  mobileBilling, number, review, saveConsent, withdrawMarketing,
} from './customer-ui'

async function declineSearch(page: Page) {
  await button(page, 'Customer').click()
  await acknowledgeNotice(page)
  await field(page, 'Phone number').fill(number)
  await expect(button(page, 'Find customer')).toBeDisabled()
  await button(page, 'Continue as walk-in').click()
}

test('CUS-01/02 · permission gates both searches and storage, a lost save retries once', async ({ page }) => {
  await employeePractice(page, async () => {
    const calls: string[] = []
    page.on('request', request => { if (request.url().includes('/api/customers')) calls.push(request.method()) })
    await declineSearch(page)
    expect(calls).toEqual([])
    await button(page, 'Customer').click()
    await findCustomer(page, '98765 43210')
    await expect(page.getByRole('status')).toContainText('No customer found')
    await button(page, 'Add customer').click()
    await field(page, 'Customer name').fill('Example Visitor')
    await button(page, 'Review profile').click()
    await expect(field(page, saveConsent)).toBeFocused()
    await review(page)
    await expect(page.getByText('Order contact off · Marketing off')).toBeVisible()
    await button(page, 'Edit details').click()
    await expect(field(page, 'Customer name')).toHaveValue('Example Visitor')
    await review(page)
    expect(calls).toEqual(['POST'])
    await interruptedSave(page)
  })
})

async function editNumber(page: Page) {
  await button(page, 'Edit customer').click()
  await disclose(page, 'edit')
  await field(page, saveConsent).check()
  await field(page, 'Phone number').fill('+1 202 555 0112')
  await expect(field(page, saveConsent)).not.toBeChecked()
  await review(page)
  await expect(page.getByRole('status')).toContainText('removes verification')
  await button(page, 'Save customer').click()
  await expect(button(page, 'Edit customer')).toBeVisible()
  await expect(page.getByText('Order contact off · Marketing off')).toBeVisible()
}

test('CUS-03/04 · on a phone, edit billing and permissions and reset both after a number change', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 })
  await employeePractice(page, async () => {
    await askOwner(page, 'Add a customer')
    await acknowledgeNotice(page)
    await mobileBilling(page)
    await expect(page.getByText('GSTIN 27ABCDE1234F1Z0')).toHaveCount(0)
    await expect(page.getByText('Order contact on · Marketing on')).toBeVisible()
    await expectCustomerFits(page)
    await button(page, 'Close').click()
    await withdrawMarketing(page)
    await expect(page.getByText('Order contact on · Marketing off')).toBeVisible()
    await editNumber(page)
    await expectCustomerFits(page)
  })
})

async function unavailableGateway(page: Page) {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.route('**/api/customers/otp', route => route.abort('connectionreset'))
  await askOwner(page, 'Verify customer phone')
  await expect(page.getByText(/Phone verification is unavailable/)).toBeVisible()
  await button(page, 'Continue as walk-in').click()
  await expect(button(page, 'Customer')).toContainText('Walk-in')
}

test('OTP-05 · disabled verification asks for no personal details and never blocks a walk-in', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 })
  await employeePractice(page, async () => {
    await addExample(page)
    await expect(button(page, 'Verification off')).toBeDisabled()
    await button(page, 'Order history').click()
    await disclose(page, 'history')
    await expect(page.getByText('No linked orders yet.')).toBeVisible()
    await button(page, 'Close').click()
    const calls: string[] = []
    page.on('request', request => { if (request.url().includes('/api/customers')) calls.push(request.method()) })
    await askOwner(page, 'Verify customer phone')
    await expect(page.getByText(/Phone verification is off/)).toBeVisible()
    await expect(field(page, 'Phone number')).toHaveCount(0)
    await expect(button(page, 'Send code')).toHaveCount(0)
    await expectCustomerFits(page)
    await button(page, 'Close').click()
    await unavailableGateway(page)
    expect(calls).not.toContain('POST')
  })
})

async function linkByPrompt(page: Page) {
  await button(page, 'Order with AI').click()
  await field(page, 'Order instructions').fill('Link customer to this order ' + number)
  await field(page, 'Order instructions').press('Enter')
  await acknowledgeNotice(page)
  await expect(field(page, 'Phone number')).toHaveValue('+91' + number)
  await field(page, lookupConsent).check()
  await button(page, 'Find customer').press('Enter')
  await linkCustomer(page)
}

test('CUS-06/08 · local prompt links an order only after consent, history shows paid lines privately', async ({ page }) => {
  await employeePractice(page, async () => {
    await button(page, 'Add Cappuccino').click()
    await addExample(page)
    await button(page, 'Close').click()
    await linkByPrompt(page)
    await button(page, 'Charge').click()
    await expect(page.getByRole('dialog')).toContainText('•••• 3210')
    await button(page, 'Confirm cash').click()
    await expect(button(page, 'New order')).toBeVisible()
    await expect(page.getByRole('dialog')).not.toContainText('Example Visitor')
    await button(page, 'New order').click()
    await expect(button(page, 'Customer')).toContainText('Walk-in')
    await askOwner(page, 'Show customer order history')
    await findCustomer(page)
    await disclose(page, 'history')
    await expect(page.getByRole('dialog')).toContainText('Receipt #0001')
    await expect(page.getByRole('dialog')).toContainText('1 × Cappuccino')
  })
})

test('CUS-07/09 · duplicate recovery requires fresh consent and an unlink request can be cancelled', async ({ page }) => {
  await employeePractice(page, async () => {
    await button(page, 'Add Cappuccino').click()
    await addExample(page)
    await button(page, 'Close').click()
    await collide(page)
    await expect(button(page, 'Find customer')).toBeDisabled()
    await field(page, lookupConsent).check()
    await button(page, 'Find customer').click()
    await expect(page.getByRole('dialog')).toContainText('•••• 3210')
    await linkCustomer(page)
    await askOwner(page, 'Continue as walk-in')
    await button(page, 'Close').click()
    await expect(button(page, 'Customer')).toContainText('•••• 3210')
    await askOwner(page, 'Continue as walk-in')
    await button(page, 'Continue as walk-in').click()
    await expect(button(page, 'Customer')).toContainText('Walk-in')
    await expect(button(page, 'Charge')).toBeEnabled()
  })
})
