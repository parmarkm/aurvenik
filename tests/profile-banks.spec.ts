import { stockCoffee, payReviewed } from './cleared-sale'
import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import { button } from './batch-fixture'
import { askOwner, legalName, ownerPractice } from './company-fixture'
import { confirmProfile, field, openProfile, profile, recoverProfile } from './profile-fixture'
import { prepareSites } from './sites-fixture'

const collections = '000023451234'
const payments = '000067895678'
const hidden = [collections, payments, 'example@upi', 'merchant-123']

async function addAccount(page: Page, number: string) {
  const receive = number === collections
  await field(page, 'Bank name').fill('Practice Bank')
  await field(page, 'Branch').fill('Market Road')
  await field(page, 'Account holder').fill(legalName)
  await field(page, 'Account number').fill(number)
  await field(page, 'IFSC').fill('EXAM0001234')
  await field(page, 'Account type').selectOption({ label: 'Current' })
  if (receive) {
    await field(page, 'UPI ID').fill('example@upi')
    await field(page, 'Gateway reference').fill('merchant-123')
  }
  await field(page, 'Default for collections').selectOption(receive ? 'yes' : 'no')
  await field(page, 'Default for payments').selectOption(receive ? 'no' : 'yes')
  await button(page, 'Review changes').press('Enter')
  if (receive) await recoverProfile(page)
  else await confirmProfile(page)
  await expect(profile(page)).toContainText('•••• ' + number.slice(-4))
}

async function maskedList(page: Page) {
  await expect(profile(page)).toContainText('•••• 1234')
  await expect(profile(page)).toContainText('•••• 5678')
  for (const value of hidden) await expect(profile(page)).not.toContainText(value)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
}

test('PRO-005 bank defaults stay private across a retry and two masked account views', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 })
  await ownerPractice(page, async store => {
    await prepareSites(store)
    const initial = await store.settings.read()
    await askOwner(page, 'Add bank account')
    await addAccount(page, collections)
    await page.reload()
    await openProfile(page)
    await button(page, 'Bank accounts').press('Enter')
    await button(page, 'Add bank account').press('Enter')
    await addAccount(page, payments)
    await maskedList(page)
    await page.reload()
    await askOwner(page, 'Show company bank accounts')
    await maskedList(page)
    expect((await store.company.profile()).revision).toBe(2)
    expect(await store.settings.read()).toEqual(initial)
    await stockCoffee(store)
    const receipt = await payReviewed(store, {
      operationId: randomUUID(), service: 'Dine in', items: [{ productId: 'coffee', quantity: 1 }],
    })
    const output = JSON.stringify([receipt, await store.activity.read({ search: '' })])
    for (const value of hidden) expect(output).not.toContain(value)
  })
})
