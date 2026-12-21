import { expect, test, type Page } from '@playwright/test'
import { button } from './batch-fixture'
import { askOwner } from './company-fixture'
import { disclose, expectCustomerFits, findCustomer, number, saveConsent } from './customer-ui'
import { customerInput, customerOwner } from './customerFixture'
import { employeePractice, field } from './employee-fixture'

async function decline(page: Page) {
  await expect(page.getByText('Your privacy choices')).toBeVisible()
  await expect(page.getByRole('dialog')).toContainText('under 18')
  await expect(field(page, 'Customer name')).toHaveCount(0)
  await expect(field(page, 'Phone number')).toHaveCount(0)
  await expect(button(page, 'Continue to customer')).toBeDisabled()
  await expectCustomerFits(page)
  await button(page, 'Continue as walk-in').click()
}

test('DP-01 · no personal fields before the notice, refusal stays anonymous from the screen or prompt', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await employeePractice(page, async () => {
    const calls: string[] = []
    page.on('request', request => { if (request.url().includes('/api/customers')) calls.push(request.method()) })
    await button(page, 'Add Cappuccino').click()
    await page.getByRole('button', { name: /View order/ }).click()
    await button(page, 'Customer').click()
    await decline(page)
    await askOwner(page, 'Add a customer')
    await decline(page)
    await page.getByRole('button', { name: /View order/ }).click()
    await expect(button(page, 'Customer')).toContainText('Walk-in')
    await expect(button(page, 'Charge')).toBeEnabled()
    expect(calls).toEqual([])
  })
})

function customerPosts(page: Page) {
  const posts: string[] = []
  page.on('request', request => {
    const path = new URL(request.url()).pathname
    if (path.startsWith('/api/customers/') && request.method() === 'POST') posts.push(path)
  })
  return posts
}

async function masked(page: Page) {
  await expect(button(page, 'Edit customer')).toBeVisible()
  const modal = page.getByRole('dialog')
  await expect(modal).toContainText('•••• 3210')
  await expect(modal).not.toContainText('Example Visitor')
  await expect(modal).not.toContainText('visitor@example.invalid')
  await expect(modal).not.toContainText(number)
}

test('DP-02 · minimal lookup, separate profile and history approvals, changed fields require a new save decision', async ({ page }) => {
  await employeePractice(page, async ({ store }) => {
    await store.customers.save(customerInput({ email: 'visitor@example.invalid' }), customerOwner)
    const posts = customerPosts(page)
    await button(page, 'Customer').click()
    await findCustomer(page)
    await masked(page)
    await button(page, 'Order history').click()
    await button(page, 'Back to customer').click()
    await button(page, 'Edit customer').click()
    await expect(field(page, 'Email (optional)')).toHaveCount(0)
    expect(posts).toEqual(['/api/customers/lookup'])
    await disclose(page, 'edit')
    await expect(field(page, 'Email (optional)')).toHaveValue('visitor@example.invalid')
    await field(page, saveConsent).check()
    await field(page, 'Customer name').fill('Updated Visitor')
    await expect(field(page, saveConsent)).not.toBeChecked()
    await button(page, 'Cancel').click()
    await masked(page)
    expect(posts).toEqual(['/api/customers/lookup', '/api/customers/details'])
  })
})
