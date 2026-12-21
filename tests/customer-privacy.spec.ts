import { expect, test, type Page } from '@playwright/test'
import { button } from './batch-fixture'
import { askOwner } from './company-fixture'
import { disclose, expectCustomerFits, findCustomer } from './customer-ui'
import { customerInput, customerLookup, customerOwner } from './customerFixture'
import { employeePractice, field } from './employee-fixture'

const erase = (page: Page) => button(page, 'Erase profile permanently')

async function approve(page: Page) {
  await expect(erase(page)).toBeDisabled()
  await field(page, 'I verified the requester’s authority and the correct profile').check()
  await expect(erase(page)).toBeDisabled()
  await field(page, 'I checked retention requirements and approved erasure').check()
  await expect(erase(page)).toBeEnabled()
  await expectCustomerFits(page)
}

async function interrupt(page: Page) {
  const attempts: string[] = []
  await page.route('**/api/customers/erase', async route => {
    const body = route.request().postDataJSON()
    attempts.push(body.operationId)
    expect(body).not.toHaveProperty('profile')
    if (attempts.length > 1) return route.continue()
    expect((await route.fetch()).ok()).toBe(true)
    await route.abort('connectionreset')
  })
  await erase(page).click()
  await button(page, 'Retry erasure').click()
  await expect(page.getByRole('status')).toContainText('Customer profile erased')
  expect(attempts[0]).toBeTruthy()
  expect(attempts).toEqual([attempts[0], attempts[0]])
  await button(page, 'Done').click()
}

async function openDetails(page: Page, other: Page) {
  await other.goto(page.url())
  await button(other, 'Customer').click()
  await findCustomer(other)
  await button(other, 'Edit customer').click()
  await disclose(other, 'edit')
  await expect(field(other, 'Customer name')).toHaveValue('Example Visitor')
}

test('DP-03 · manual approval removes the private view in a second tab and survives an interrupted reply', async ({ page }) => {
  await employeePractice(page, async ({ store }) => {
    const customer = await store.customers.save(customerInput(), customerOwner)
    const other = await page.context().newPage()
    try {
      await openDetails(page, other)
      await button(page, 'Add Cappuccino').click()
      await button(page, 'Customer').click()
      await findCustomer(page)
      await button(page, 'Review erasure').click()
      await approve(page)
      await interrupt(page)
      await expect(field(other, 'Customer name')).toHaveCount(0)
      await expect(other.getByRole('alert')).toContainText('profile was erased')
      await expect(button(page, 'Remove Cappuccino')).toBeVisible()
      expect((await store.customers.lookup(customerLookup(customer), customerOwner)).customer).toBeNull()
      expect((await store.activity.read({ search: 'Customer erasure' })).events).toHaveLength(1)
    } finally {
      await other.close()
    }
  })
})

test('DP-03 · the local erasure prompt opens review without deleting and the Owner can cancel', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await employeePractice(page, async ({ store }) => {
    const saved = await store.customers.save(customerInput(), customerOwner)
    const requests: string[] = []
    page.on('request', event => { if (event.url().endsWith('/api/customers/erase')) requests.push(event.method()) })
    await askOwner(page, 'Review customer erasure')
    await findCustomer(page)
    await approve(page)
    await button(page, 'Cancel').click()
    await expect(button(page, 'Review erasure')).toBeVisible()
    expect(requests).toEqual([])
    expect((await store.customers.lookup(customerLookup(saved), customerOwner)).customer).toEqual(saved)
  })
})
