import { expect, test, type Page } from '@playwright/test'
import { button } from './batch-fixture'
import { bookField, confirmBook, recoverBook } from './books-fixture'
import { journal, seedJournal } from './books-posting'
import { askOwner, ownerPractice } from './company-fixture'
import { openWorkspace } from './workspace'

const reversal = { kind: 'reverse', original: 6, date: '2026-04-08', reason: 'Incorrect expense classification' }

async function reviewReversal(page: Page, prompt: boolean) {
  if (prompt) await askOwner(page, 'Reverse entry 6')
  else {
    await openWorkspace(page, 'Books')
    await button(page, 'Entries').click()
    await button(page, 'Reverse entry #6').press('Enter')
  }
  await bookField(page, 'Reversal date').fill(reversal.date)
  await bookField(page, 'Reason').fill(reversal.reason)
  await button(page, 'Review changes').press('Enter')
  await expect(button(page, 'Confirm changes')).toBeEnabled()
  const lines = page.getByRole('main').getByRole('listitem')
  await expect(lines.filter({ hasText: '5000' }).filter({ hasText: 'Credit ₹125.50' })).toBeVisible()
  await expect(lines.filter({ hasText: '1100' }).filter({ hasText: 'Debit ₹125.50' })).toBeVisible()
}

async function checkLinkedEntries(page: Page) {
  const main = page.getByRole('main')
  for (const text of ['Reversal of #6', 'Reversed by #7', 'Packaging purchase', reversal.reason, reversal.date]) {
    await expect(main).toContainText(text)
  }
  await expect(button(page, 'Reverse entry #6')).toHaveCount(0)
  await expect(button(page, 'Reverse entry #7')).toHaveCount(0)
}

for (const prompt of [false, true]) {
  test('ACC-005 reverses one journal via ' + (prompt ? 'prompt' : 'keyboard'), async ({ page }) => {
    const width = prompt ? 320 : 1280
    await page.setViewportSize({ width, height: 800 })
    await ownerPractice(page, async store => {
      await seedJournal(store)
      const before = await store.company.books()
      await reviewReversal(page, prompt)
      expect(await store.company.books()).toEqual(before)
      if (prompt) await recoverBook(page)
      else await confirmBook(page)
      await checkLinkedEntries(page)
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
      const { entries, revision } = await store.company.books()
      expect(revision).toBe(7)
      expect(entries.slice(0, 6)).toEqual(before.entries)
      expect(entries[5].change).toEqual(journal)
      expect(entries[6].change).toEqual(reversal)
      expect(entries[6].actor).toBe('fixture-owner')
    })
  })
}
