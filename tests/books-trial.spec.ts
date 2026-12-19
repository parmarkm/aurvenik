import { expect, test, type Page } from '@playwright/test'
import type { openStore } from '../server/store'
import { button } from './batch-fixture'
import { bookField } from './books-fixture'
import { seedChange, seedJournal } from './books-posting'
import { askOwner, ownerPractice } from './company-fixture'
import { openWorkspace } from './workspace'

const april = '2026-04-01'
const may = '2026-05-01'

async function seedCorrection(store: Awaited<ReturnType<typeof openStore>>) {
  await seedJournal(store)
  await seedChange(store, { kind: 'period', start: may, end: '2026-05-31' })
  await seedChange(store, { kind: 'lock', start: april, reason: 'Reconciled April' })
  await seedChange(store, { kind: 'reverse', original: 6, date: may, reason: 'Incorrect expense classification' })
}

async function amounts(page: Page, period: string) {
  await expect(bookField(page, 'Report period')).toHaveValue(period)
  const main = page.getByRole('main')
  await expect(main).toContainText('Balanced')
  await expect(main).toContainText('₹1,000.00')
  if (period === 'opening') await expect(main).not.toContainText('₹125.50')
  else {
    await expect(main).toContainText('₹125.50')
    await expect(main).toContainText('₹874.50')
  }
  if (period === april) await expect(main).toContainText('Locked')
  return (await main.innerText()).match(/₹[\d,]+\.\d{2}/g)
}

async function compareReports(page: Page) {
  await openWorkspace(page, 'Books')
  await button(page, 'Trial balance').press('Enter')
  const initial = await amounts(page, 'opening')
  await bookField(page, 'Report period').selectOption(april)
  const locked = await amounts(page, april)
  await page.reload()
  await askOwner(page, 'Show the opening trial balance')
  expect(await amounts(page, 'opening')).toEqual(initial)
  await askOwner(page, 'Show trial balance for period starting 2026-04-01')
  expect(await amounts(page, april)).toEqual(locked)
}

async function traceBank(page: Page) {
  await bookField(page, 'Report period').selectOption(may)
  await amounts(page, may)
  await button(page, 'View entries for 1100').press('Enter')
  const main = page.getByRole('main')
  for (const text of ['#5', 'Initial company balances', '#6', 'Packaging purchase', '#9', 'Incorrect expense classification']) {
    await expect(main).toContainText(text)
  }
}

for (const width of [320, 1280]) {
  test('ACC-007 reconciles opening, locked April and May correction at ' + width + 'px', async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    await ownerPractice(page, async store => {
      await seedCorrection(store)
      const before = await store.company.books()
      const sales = await store.today()
      await compareReports(page)
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
      await traceBank(page)
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
      expect(await store.company.books()).toEqual(before)
      expect(await store.today()).toEqual(sales)
    })
  })
}

test('ACC-007 distinguishes an unknown date from a valid empty period without posting', async ({ page }) => {
  await ownerPractice(page, async store => {
    await seedJournal(store)
    await seedChange(store, { kind: 'period', start: may, end: '2026-05-31' })
    const before = await store.company.books()
    await askOwner(page, 'Show trial balance for period starting 2026-06-01')
    await expect(page.getByRole('alert')).toContainText('No accounting period starts on this date')
    await bookField(page, 'Report period').selectOption(may)
    const bank = page.getByRole('row').filter({ hasText: 'Bank' })
    await expect(bank).toContainText('₹874.50')
    await expect(bank).not.toContainText('₹125.50')
    await button(page, 'Refresh books').click()
    await expect(bank).toContainText('₹874.50')
    expect(await store.company.books()).toEqual(before)
  })
})
