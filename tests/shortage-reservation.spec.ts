import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import { button } from './batch-fixture'
import { login } from './practice-day/setup'
import { password, practice, type Store } from './shortage-fixture'
import { openWorkspace } from './workspace'

async function reserveOne(page: Page, url: string, username: string) {
  await page.goto(url)
  await login(page, { username, password })
  await button(page, 'Add Sourdough Loaf').click()
  await expect(button(page, 'Charge')).toBeEnabled()
}

async function oneRemaining(store: Store) {
  const { preview: { day, cash, version, stock } } = await store.closing.view(false)
  expect(stock[0]).toMatchObject({ outlet: 2, reserved: 2 })
  const counts = { 1: { bakery: 3, outlet: 1 } }
  await store.closing.submit({ id: randomUUID(), day, cash, version, counts }, 'cashier')
}

async function charge(page: Page) {
  await button(page, 'Charge').click()
  await button(page, 'Confirm cash').click()
}

test('a blocked cashier keeps the same cart and sees who can resolve a shortage', async ({ page, browser }) => {
  await practice(browser, false, async (owner, store, url) => {
    await reserveOne(owner, url, 'owner')
    await reserveOne(page, url, 'cashier')
    await oneRemaining(store)
    await button(page, 'Charge').click()
    await expect(page.getByRole('dialog')).toContainText('Ask the owner to review it in Night close')
    await expect(button(page, 'Confirm cash')).toHaveCount(0)
    expect((await store.today()).count).toBe(1)
    await button(page, 'Back to basket').click()
    await openWorkspace(owner, 'Night close')
    await expect(button(owner, 'Confirm missing')).toBeDisabled()
    await button(owner, 'Mark found').click()
    await owner.getByLabel('Review reason').fill('Located at the packing table')
    await button(owner, 'Confirm found stock').click()
    await expect(owner.getByText('Resolved shortages (1)')).toBeVisible()
    await charge(page)
    await expect(page.getByRole('dialog')).toContainText('Payment complete')
    expect((await store.today()).count).toBe(2)
    expect((await store.stock.read()).bread.outlet).toBe(0)
  })
})
