import { expect, test, type Page } from '@playwright/test'
import { button } from './batch-fixture'
import { bookField, confirmBook, recoverBook } from './books-fixture'
import { seedChange, seedJournal } from './books-posting'
import { askOwner, ownerPractice } from './company-fixture'
import { openWorkspace } from './workspace'

const lock = { kind: 'lock', start: '2026-04-01', reason: 'April reconciliation complete' }
const action = 'Lock period starting 2026-04-01'

async function reviewLock(page: Page, prompt: boolean) {
  if (prompt) await askOwner(page, 'Lock accounting period starting 2026-04-01')
  else {
    await openWorkspace(page, 'Books')
    await button(page, 'Periods').click()
    await button(page, action).press('Enter')
  }
  await bookField(page, 'Reason').fill(lock.reason)
  await button(page, 'Review changes').press('Enter')
  await expect(page.getByRole('main')).toContainText(/permanent/i)
  await expect(button(page, 'Confirm changes')).toBeEnabled()
}

async function verifyLock(page: Page) {
  const main = page.getByRole('main')
  await expect(main).toContainText('Locked')
  await expect(main).toContainText(lock.reason)
  await expect(button(page, action)).toHaveCount(0)
  await button(page, 'History').click()
  await expect(main).toContainText(lock.reason)
  await expect(main).toContainText('fixture-owner')
}

async function correctInMay(page: Page) {
  await askOwner(page, 'Reverse entry 6')
  await bookField(page, 'Reason').fill('Incorrect expense classification')
  await bookField(page, 'Reversal date').fill('2026-04-30')
  await button(page, 'Review changes').click()
  await expect(page.getByRole('alert')).toContainText(/locked/i)
  await expect(button(page, 'Confirm changes')).toHaveCount(0)
  await bookField(page, 'Reversal date').fill('2026-05-01')
  await button(page, 'Review changes').click()
  await confirmBook(page)
  await expect(page.getByRole('main')).toContainText('Reversed by #9')
}

for (const prompt of [false, true]) {
  test('ACC-006 locks April via ' + (prompt ? 'prompt' : 'keyboard'), async ({ page }) => {
    const width = prompt ? 320 : 1280
    await page.setViewportSize({ width, height: 800 })
    await ownerPractice(page, async store => {
      await seedJournal(store)
      await seedChange(store, { kind: 'period', start: '2026-05-01', end: '2026-05-31' })
      const { settings, record } = await store.closing.view(false)
      const original = await store.company.books()
      await reviewLock(page, prompt)
      await button(page, 'Cancel').click()
      expect(await store.company.books()).toEqual(original)
      await reviewLock(page, prompt)
      if (prompt) await recoverBook(page)
      else await confirmBook(page)
      await verifyLock(page)
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
      await correctInMay(page)
      const { entries, revision } = await store.company.books()
      expect(entries.slice(0, 7)).toEqual(original.entries)
      expect(entries[7].change).toEqual(lock)
      expect(entries[8].change).toMatchObject({ kind: 'reverse', original: 6, date: '2026-05-01' })
      expect(revision).toBe(9)
      expect(await store.closing.view(false)).toMatchObject({ settings, record })
    })
  })
}
