import { expect, test, type Page } from '@playwright/test'
import { button } from './batch-fixture'
import { acknowledgeNotice, linkCustomer } from './customer-ui'
import { customerInput, customerLookup, customerOwner, editCustomer } from './customerFixture'
import { employeePractice, switchToBarista } from './employee-fixture'

const phone = '9876543210'
const masked = 'E… · •••• 3210'

async function link(page: Page, prompt = false) {
  if (prompt) {
    await button(page, 'Order with AI').click()
    await page.getByLabel('Order instructions').fill('Link customer to this order ' + phone)
    await button(page, 'Review order').click()
    await acknowledgeNotice(page)
    await expect(page.getByLabel('Phone number')).toHaveValue('+91' + phone)
  } else {
    await button(page, 'Customer').click()
    await acknowledgeNotice(page)
    await page.getByLabel('Phone number').fill(phone)
  }
  await page.getByLabel('Permission to look up this customer').check()
  await button(page, 'Find customer').click()
  await linkCustomer(page)
  await expect(button(page, 'Customer')).toContainText(masked)
  const storage = await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))
  expect(storage).not.toContain(phone)
  expect(storage).not.toContain(masked)
  expect(storage).not.toContain('Example Visitor')
}

async function interruptPayment(page: Page, id: string) {
  const bodies: string[] = []
  await page.route('**/api/checkout', async route => {
    bodies.push(route.request().postData()!)
    expect(route.request().postDataJSON().linkConsent).toBe('DPDP-1')
    expect(route.request().postDataJSON().customer).toEqual({ id, revision: 1 })
    if (bodies.length > 1) return route.continue()
    expect((await route.fetch()).ok()).toBe(true)
    await route.abort('connectionreset')
  })
  await button(page, 'Charge').click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText(masked)
  await expect(dialog).not.toContainText(phone)
  await button(page, 'Confirm cash').click()
  await expect(button(page, 'Retry checkout')).toBeVisible()
  await page.reload()
  await button(page, 'Retry checkout').click()
  await expect(dialog).toContainText('Payment complete')
  expect(bodies).toEqual([bodies[0], bodies[0]])
  await expect(dialog).not.toContainText(masked)
  await button(page, 'New order').click()
  await expect(button(page, 'Customer')).toContainText('Walk-in')
}

test('linked cash retries the reviewed reference once across reload, with a fresh walk-in next', async ({ page }) => {
  await employeePractice(page, async ({ store }) => {
    const customer = await store.customers.save(customerInput(), customerOwner)
    await button(page, 'Add Cappuccino').click()
    await link(page, true)
    await expect(page.getByLabel('Order instructions')).toHaveValue('')
    await interruptPayment(page, customer.id)
    const history = await store.customers.lookup(customerLookup(customer), customerOwner)
    expect(history.orders).toHaveLength(1)
    expect((await store.today()).count).toBe(1)
  })
})

async function resume(page: Page) {
  await button(page, 'Held orders').click()
  await button(page, 'Resume Table 3').click()
  await button(page, 'Resume order').click()
  await expect(button(page, 'Remove Cappuccino')).toBeVisible()
  await expect(button(page, 'Customer')).toContainText('Walk-in')
}

async function hold(page: Page) {
  await button(page, 'Held orders').click()
  await page.getByLabel('Order label').fill('Table 3')
  await button(page, 'Hold order').click()
  await resume(page)
}

test('hold, put back, clearing and account switches discard the selection', async ({ page }) => {
  await employeePractice(page, async ({ store, barista }) => {
    await store.customers.save(customerInput(), customerOwner)
    await button(page, 'Add Cappuccino').click()
    await link(page)
    await button(page, 'Clear').click()
    await button(page, 'Clear order').click()
    await expect(button(page, 'Customer')).toContainText('Walk-in')
    await button(page, 'Add Cappuccino').click()
    await link(page)
    await hold(page)
    await link(page)
    await button(page, 'Put back').click()
    await button(page, 'Return original').click()
    await resume(page)
    await link(page)
    await switchToBarista(page, barista)
    await expect(button(page, 'Customer')).toContainText('Walk-in')
  })
})

async function loseRequest(page: Page) {
  await link(page)
  await button(page, 'Charge').click()
  await page.route('**/api/checkout', route => route.abort('connectionreset'), { times: 1 })
  await button(page, 'Confirm cash').click()
  await expect(button(page, 'Retry checkout')).toBeVisible()
  await page.reload()
}

for (const held of [false, true]) {
  test('a rejected retry releases the recovered ' + (held ? 'hold' : 'cart') + ' claim after reload', async ({ page }) => {
    await employeePractice(page, async ({ store }) => {
      const customer = await store.customers.save(customerInput(), customerOwner)
      await button(page, 'Add Cappuccino').click()
      if (held) await hold(page)
      await loseRequest(page)
      await store.customers.save(editCustomer(customer, { name: 'Edited Visitor' }), customerOwner)
      const release = page.waitForResponse(held ? '**/api/holds/release' : '**/api/carts/unclaim')
      await button(page, 'Retry checkout').click()
      expect((await release).ok()).toBe(true)
      expect((await release).request().postDataJSON()).not.toHaveProperty('customer')
      await button(page, held ? 'Dismiss' : 'Review order').click()
      if (held) await resume(page)
      await expect(button(page, 'Customer')).toContainText('Walk-in')
      await button(page, 'Charge').click()
      await button(page, 'Confirm cash').click()
      await expect(page.getByRole('dialog')).toContainText('Payment complete')
      expect((await store.today()).count).toBe(1)
    })
  })
}

test('a stale linked revision requires fresh review and preserves the basket for walk-in', async ({ page }) => {
  await employeePractice(page, async ({ store }) => {
    const customer = await store.customers.save(customerInput(), customerOwner)
    await button(page, 'Add Cappuccino').click()
    await link(page)
    await button(page, 'Charge').click()
    await expect(button(page, 'Confirm cash')).toBeEnabled()
    await store.customers.save(editCustomer(customer, { name: 'Edited Visitor' }), customerOwner)
    await button(page, 'Confirm cash').click()
    await expect(page.getByRole('dialog', { name: 'Review customer' })).toBeVisible()
    await button(page, 'Review order').click()
    await expect(button(page, 'Customer')).toContainText('Walk-in')
    await expect(button(page, 'Remove Cappuccino')).toBeVisible()
    await button(page, 'Charge').click()
    await button(page, 'Confirm cash').click()
    await expect(page.getByRole('dialog')).toContainText('Payment complete')
    const history = await store.customers.lookup(customerLookup(customer), customerOwner)
    expect(history.orders).toHaveLength(0)
    expect((await store.today()).count).toBe(1)
  })
})
