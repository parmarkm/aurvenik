import { expect, type Page } from '@playwright/test'
import { button } from '../batch-fixture'
import { ask } from './setup'

export async function dispatch(chef: Page) {
  await button(chef, 'Confirm output').click()
  const dialog = chef.getByRole('dialog')
  await expect(dialog).toContainText('10 produced in the bakery')
  await chef.getByLabel('Units sent to outlet').fill('7')
  await button(chef, 'Confirm dispatch').click()
  await expect(dialog).toContainText('3 in bakery · 7 in transit')
  await button(chef, 'Done').click()
}

async function loseReply(page: Page, path: string) {
  await page.route('**/api/' + path, async route => {
    const response = await route.fetch()
    expect(response.ok()).toBeTruthy()
    await route.abort()
  }, { times: 1 })
}

export async function receive(page: Page) {
  const loaf = button(page, 'Add Practice Loaf')
  await expect(loaf).toBeDisabled()
  await ask(page, 'Receive products')
  await expect(page.getByRole('heading', { name: 'Receive products' })).toBeVisible()
  await expect(button(page, 'View Plan #0001').locator('strong')).toHaveText('7 in transit')
  await ask(page, 'Receive 7 units from batch 1')
  await loseReply(page, 'batches/1/receipts')
  await button(page, 'Confirm outlet receipt').click()
  await button(page, 'Retry receipt').click()
  await expect(page.getByRole('dialog')).toContainText('7 available to sell at outlet')
  await button(page, 'Done').click()
  await button(page, 'Point of sale').click()
  await expect(loaf).toContainText('10 available · 7 outlet · 3 bakery')
}

export async function sell(page: Page) {
  const scan = page.getByLabel('Search menu')
  for (let count = 1; count <= 5; count++) {
    await scan.fill('P000001')
    await scan.press('Enter')
    await expect(page.getByRole('complementary')).toContainText('P000001 × ' + count)
  }
  await loseReply(page, 'checkout')
  await button(page, 'Charge').click()
  await button(page, 'Confirm cash').click()
  await button(page, 'Retry checkout').click()
  await expect(page.getByRole('dialog')).toContainText('₹300')
  await button(page, 'New order').click()
  await expect(button(page, 'Add Practice Loaf')).toContainText('5 available · 2 outlet · 3 bakery')
}

export async function report(page: Page) {
  await ask(page, 'Report 1 unit as outlet waste from batch 1')
  await expect(page.getByLabel('Waste quantity')).toHaveValue('1')
  await page.getByLabel('Reason', { exact: true }).fill('Torn packet')
  await page.getByLabel('Waste photo', { exact: true }).setInputFiles('public/branding/nuark.png')
  await button(page, 'Submit waste for review').click()
  await expect(page.getByRole('dialog')).toContainText('1 awaiting review')
  await expect(button(page, 'Approve waste')).toHaveCount(0)
  await button(page, 'Done').click()
}

export async function approve(owner: Page) {
  await ask(owner, 'Approve waste report #1 for batch 1')
  await expect(owner.getByRole('img', { name: 'Waste evidence for report #1' })).toBeVisible()
  await button(owner, 'Approve waste').click()
  await expect(owner.getByRole('dialog')).toContainText('outlet · approved')
  await button(owner, 'Done').click()
}

export async function sign(page: Page, owner: Page) {
  await ask(page, 'Set counted cash to ₹300')
  await page.getByLabel('bakery count for batch 1').fill('3')
  await page.getByLabel('outlet count for batch 1').fill('1')
  await expect(page.getByText('Cash difference ₹0')).toBeVisible()
  await button(page, 'Submit for second sign-off').click()
  await expect(page.getByRole('status')).toContainText('Awaiting second sign-off from owner')
  await ask(owner, 'Sign night close')
  await expect(owner.getByRole('status')).toContainText('Awaiting second sign-off')
  await button(owner, 'Sign off close').click()
  await expect(owner.getByRole('status')).toContainText('Signed by owner')
}
