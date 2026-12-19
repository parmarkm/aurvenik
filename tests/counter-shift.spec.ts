import { scryptSync } from 'node:crypto'
import { resolve } from 'node:path'
import fastifyStatic from '@fastify/static'
import { expect, test, type Page } from '@playwright/test'
import { buildApp } from '../server/app'
import { openBakeryFixture } from './bakery-store'
import { button, manual } from './batch-fixture'
import { openWorkspace } from './workspace'

const password = 'test-only-shift-password'
const salt = Buffer.alloc(16, 2)
const verifier = salt.toString('hex') + ':' + scryptSync(password, salt, 64).toString('hex')

async function enter(page: Page, url: string, username: string) {
  await page.goto(url)
  await page.getByLabel('Username').fill(username)
  await page.getByLabel('Password').fill(password)
  await button(page, 'Sign in').click()
  await expect(button(page, 'Workspaces')).toBeVisible()
}

async function dispatch(page: Page) {
  await expect(button(page, 'Point of sale')).toHaveCount(0)
  await manual(page)
  await button(page, 'Review plan').click()
  await button(page, 'Save plan').click()
  await button(page, 'View Plan #0001').click()
  await page.getByLabel('Expected ready time (IST)').fill('2026-12-13T16:00')
  await button(page, 'Start production').click()
  await expect(page.getByLabel('Production status')).toContainText('In progress')
  await button(page, 'Confirm output').click()
  await page.getByLabel('Units sent to outlet').fill('7')
  await button(page, 'Confirm dispatch').click()
  await expect(page.getByRole('dialog')).toContainText('3 in bakery · 7 in transit')
  await expect(page.getByLabel('Units received at outlet')).toHaveCount(0)
}

async function receive(page: Page) {
  const tile = button(page, 'Add Sourdough Loaf')
  await expect(tile).toBeDisabled()
  await expect(tile).toContainText('No outlet stock')
  await openWorkspace(page, 'Receive products')
  await expect(page.getByRole('heading', { name: 'Incoming from bakery' })).toBeVisible()
  await expect(button(page, 'View Plan #0001')).toContainText('7 in transit')
  await expect(button(page, 'Receive materials')).toHaveCount(0)
  await expect(button(page, 'Plan batch')).toHaveCount(0)
  await button(page, 'View Plan #0001').click()
  await expect(page.getByLabel('Units sent to outlet')).toHaveCount(0)
  await page.getByLabel('Units received at outlet').fill('7')
  await button(page, 'Confirm outlet receipt').click()
  await expect(page.getByRole('dialog')).toContainText('7 available to sell at outlet')
  await button(page, 'Done').click()
  await button(page, 'Point of sale').click()
  await expect(tile).toContainText('10 available · 7 outlet · 3 bakery')
}

async function sell(page: Page) {
  const scan = page.getByLabel('Search menu')
  for (let count = 1; count <= 5; count++) {
    await scan.fill('P000001')
    await scan.press('Enter')
    await expect(page.getByRole('complementary')).toContainText('P000001 × ' + count)
  }
  await button(page, 'Charge').click()
  await button(page, 'Confirm cash').click()
  await expect(page.getByRole('dialog')).toContainText('₹300')
  await button(page, 'New order').click()
  await expect(button(page, 'Add Sourdough Loaf')).toContainText('5 available · 2 outlet · 3 bakery')
  await openWorkspace(page, 'Sales')
  await expect(page.getByTestId('daily-total')).toHaveText('₹300')
}

async function reportDamage(page: Page) {
  await openWorkspace(page, 'Receive products')
  await expect(page.getByRole('heading', { name: 'Incoming from bakery' })).toHaveCount(0)
  await button(page, 'View Plan #0001').click()
  await button(page, 'Waste').click()
  await button(page, 'Report waste').click()
  await page.getByLabel('Waste quantity').fill('1')
  await page.getByLabel('Reason', { exact: true }).fill('Torn packet')
  await page.getByLabel('Waste photo', { exact: true }).setInputFiles('public/branding/nuark.png')
  await button(page, 'Submit waste for review').click()
  await expect(page.getByRole('dialog')).toContainText('1 awaiting review')
  await expect(button(page, 'Approve waste')).toHaveCount(0)
  await button(page, 'Done').click()
}

async function approveAndConfigure(page: Page) {
  await openWorkspace(page, 'Batches')
  await button(page, 'Review waste · Sourdough Loaf · Plan #0001').click()
  await button(page, 'Approve waste').click()
  await expect(page.getByRole('dialog')).toContainText('1 approved · 0 awaiting review')
  await button(page, 'Done').click()
  await openWorkspace(page, 'Night close')
  await page.getByText('Close settings', { exact: true }).click()
  await page.getByLabel('Designated second signer').selectOption('owner')
  await button(page, 'Save close settings').click()
  await expect(page.getByText(/You are the designated signer/)).toBeVisible()
}

async function reconcile(page: Page, owner: Page) {
  await openWorkspace(page, 'Night close')
  await expect(page.getByRole('region', { name: 'Batch counts' })).toContainText('Expected 3')
  await page.getByLabel('bakery count for batch 1').fill('3')
  const outlet = page.getByLabel('outlet count for batch 1')
  await outlet.fill('0')
  await expect(page.getByText('Short 1')).toBeVisible()
  await outlet.fill('1')
  await expect(page.getByText('Short 1')).toHaveCount(0)
  await page.getByLabel('Counted cash').fill('300')
  await expect(page.getByText('Cash difference ₹0')).toBeVisible()
  await button(page, 'Submit for second sign-off').click()
  await expect(page.getByRole('status')).toContainText('Awaiting second sign-off from owner')
  await button(owner, 'Refresh').click()
  await button(owner, 'Sign off close').click()
  await expect(owner.getByRole('status')).toContainText('Signed by owner')
}

test('separate staff produce 10, transfer 7, sell 5, approve one damaged unit and sign the close', async ({ browser, page }) => {
  test.setTimeout(90000)
  const store = await openBakeryFixture(undefined, () => new Date('2026-12-13T09:00:00Z'))
  const app = buildApp(store, undefined, undefined, { secure: false, accounts: [
    { username: 'baker', role: 'chef', verifier }, { username: 'cashier', role: 'cashier', verifier },
    { username: 'owner', role: 'admin', verifier },
  ] })
  const chef = await browser.newPage()
  const owner = await browser.newPage()
  try {
    await app.register(fastifyStatic, { root: resolve('dist') })
    const url = await app.listen({ host: '127.0.0.1', port: 0 })
    await enter(chef, url, 'baker')
    await dispatch(chef)
    await enter(page, url, 'cashier')
    await receive(page)
    await sell(page)
    await reportDamage(page)
    await enter(owner, url, 'owner')
    await approveAndConfigure(owner)
    await reconcile(page, owner)
  } finally { await chef.close(); await owner.close(); await app.close(); await store.close() }
})
