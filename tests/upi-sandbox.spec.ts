import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import { button } from './batch-fixture'
import { choice, fits, main, practice } from './billing-ui'
import { askOwner } from './company-fixture'
import { field, switchToBarista } from './employee-fixture'
import { openWorkspace } from './workspace'

async function showQr(page: Page) {
  await button(page, 'Add Cappuccino').click()
  await askOwner(page, 'Review sandbox UPI checkout')
  await button(page, 'Charge').click()
  await expect(choice(page, 'Payment method')).toHaveValue('upi')
  await button(page, 'Generate sandbox UPI QR').click()
  const panel = page.getByRole('dialog', { name: 'Sandbox UPI payment' })
  await expect(panel).toContainText('Awaiting sandbox payment')
  await expect(panel.getByRole('img', { name: 'Sandbox UPI QR for this bill' })).toBeVisible()
  await expect(panel.getByRole('button', { name: 'Finish UPI checkout' })).toHaveCount(0)
  await button(page, 'Check UPI status').click()
  await expect(panel).toContainText('Awaiting sandbox payment')
  await fits(page)
  const link = await panel.getByRole('link', { name: 'Open Owner sandbox test' }).getAttribute('href')
  expect(link).toMatch(/\?sandbox-upi=[a-f0-9-]{36}$/)
  return link!
}

async function payInOwnerSandbox(page: Page, href: string, user: string, password: string) {
  const context = await page.context().browser()!.newContext()
  try {
    const tester = await context.newPage()
    await tester.goto(href)
    await field(tester, 'Username').fill(user)
    await field(tester, 'Password').fill(password)
    await button(tester, 'Sign in').click()
    await expect(choice(tester, 'Sandbox UPI reference')).toHaveValue(new URL(href).searchParams.get('sandbox-upi')!)
    await button(tester, 'Simulate UPI confirmation').click()
    await expect(main(tester).getByRole('region', { name: 'Sandbox UPI' })).toContainText('₹120.00 · confirmed')
  } finally { await context.close() }
}

async function finishAcrossReload(page: Page) {
  const paths: string[] = []
  await page.route('**/api/upi-sandbox/*/finish', async route => {
    paths.push(route.request().url())
    if (paths.length > 1) return route.continue()
    expect((await route.fetch()).ok()).toBe(true)
    await route.abort('connectionreset')
  })
  await button(page, 'Check UPI status').click()
  await expect(page.getByRole('dialog')).toContainText('Sandbox payment verified')
  await button(page, 'Finish UPI checkout').click()
  await expect(page.getByRole('dialog').getByRole('alert')).toBeVisible()
  await page.reload()
  await expect(page.getByRole('dialog')).toContainText('Sandbox payment verified')
  await button(page, 'Finish UPI checkout').click()
  await expect(page.getByRole('dialog', { name: 'Payment complete' })).toContainText('UPI')
  expect(paths).toEqual([paths[0], paths[0]])
}

test('PAY-06A–D · a bill QR opens the Owner sandbox and a cashier recovers one verified UPI receipt', async ({ page }) => {
  await practice(page, async ({ store, owner, ownerPassword, barista }) => {
    const { scope, revision, policy } = await store.paymentSettings.read(owner)
    await store.paymentSettings.save({ id: randomUUID(), scope, revision, policy: { ...policy, gateway: 'simulated' } }, owner)
    await switchToBarista(page, barista)
    const link = await showQr(page)
    expect(await store.today()).toMatchObject({ count: 0 })
    await payInOwnerSandbox(page, link, owner.username, ownerPassword)
    await finishAcrossReload(page)
    expect(await store.today()).toMatchObject({ count: 1, total: 12000 })
    await button(page, 'New order').click()
    await openWorkspace(page, 'Night close')
    await expect(page.getByLabel('Collections by payment method')).toContainText('UPI recorded₹120')
  }, true, true)
})
