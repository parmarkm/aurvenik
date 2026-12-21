import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'
import fastifyStatic from '@fastify/static'
import { expect, test, type Page } from '@playwright/test'
import { buildApp } from '../server/app'
import { createCustomerOtp } from '../server/customerOtp'
import { openStore } from '../server/store'
import { button } from './batch-fixture'
import { askOwner } from './company-fixture'
import { expectCustomerFits, findCustomer } from './customer-ui'
import { customerClock, customerInput, customerLookup, customerOwner, setupCustomers } from './customerFixture'
import { field } from './employee-fixture'

async function grantPermission(page: Page, password: string) {
  await field(page, 'Username').fill(customerOwner.username)
  await field(page, 'Password').fill(password)
  await button(page, 'Sign in').click()
  await askOwner(page, 'Verify customer phone')
  await findCustomer(page)
  await expect(button(page, 'Send code')).toBeDisabled()
  await field(page, 'Permission to send one code').check()
}

async function requestCode(page: Page) {
  await button(page, 'Send code').click()
  await expect(field(page, 'Verification code')).toBeVisible()
  await expectCustomerFits(page)
}

async function verifyAfterInterruption(page: Page, code: string) {
  const input = field(page, 'Verification code')
  await input.fill(code === '000000' ? '000001' : '000000')
  await button(page, 'Verify code').click()
  await expect(page.getByRole('alert')).toContainText('Incorrect code')
  const attempts: string[] = []
  await page.route('**/api/customers/verify', async route => {
    attempts.push(route.request().postDataJSON().operationId)
    if (attempts.length > 1) return route.continue()
    expect((await route.fetch()).ok()).toBe(true)
    await route.abort('connectionreset')
  })
  await input.fill(code)
  await input.press('Enter')
  await button(page, 'Retry verification').click()
  await expect(page.getByText('Phone verified', { exact: true })).toBeVisible()
  expect(attempts[0]).toBeTruthy()
  expect(attempts).toEqual([attempts[0], attempts[0]])
  await button(page, 'Continue as walk-in').click()
}

type Exercise = (messages: string[], disable: () => Promise<void>) => Promise<void>

async function verificationPractice(page: Page, exercise: Exercise) {
  await page.setViewportSize({ width: 360, height: 740 })
  const store = await openStore(undefined, customerClock)
  const messages: string[] = []
  const otp = createCustomerOtp({ clock: customerClock, deliver: async message => { messages.push(message.code) } })
  const app = buildApp(store, undefined, undefined, undefined, false, undefined, otp)
  try {
    const { password } = await setupCustomers(store)
    const profile = await store.customers.save(customerInput(), customerOwner)
    await app.register(fastifyStatic, { root: resolve('dist') })
    await page.goto(await app.listen({ host: '127.0.0.1', port: 0 }))
    await grantPermission(page, password)
    await exercise(messages, async () => {
      await store.otpSettings.save({ operationId: randomUUID(), revision: 0, enabled: false }, customerOwner)
    })
    const { customer } = await store.customers.lookup(customerLookup(profile), customerOwner)
    return { profile, customer }
  } finally {
    await app.close()
    await store.close()
  }
}

test('CUS-05 · local prompt, explicit code permission and one proof despite an interrupted reply', async ({ page }) => {
  const { customer, profile } = await verificationPractice(page, async messages => {
    await requestCode(page)
    await verifyAfterInterruption(page, messages[0])
    expect(messages).toHaveLength(1)
  })
  expect(customer).toEqual({ ...profile, revision: 2, verifiedAt: customerClock().toISOString() })
})

for (const step of ['send', 'confirm']) {
  test(`OTP-04 · disabling verification while the ${step} form is open prevents retry and leaves the profile intact`, async ({ page }) => {
    const { customer, profile } = await verificationPractice(page, async (messages, disable) => {
      if (step === 'confirm') {
        await requestCode(page)
        await field(page, 'Verification code').fill(messages[0])
      }
      await disable()
      await button(page, step === 'send' ? 'Send code' : 'Verify code').click()
      await expect(page.getByRole('alert')).toContainText('ask for permission again')
      await expect(page.getByRole('button', { name: /^Retry/ })).toHaveCount(0)
      await button(page, 'Back to customer').click()
      await expect(button(page, 'Verification off')).toBeDisabled()
      await button(page, 'Continue as walk-in').click()
      expect(messages).toHaveLength(step === 'send' ? 0 : 1)
    })
    expect(customer).toEqual(profile)
  })
}
