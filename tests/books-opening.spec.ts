import { expect, test, type Page } from '@playwright/test'
import { button } from './batch-fixture'
import { bookField, confirmBook, recoverBook } from './books-fixture'
import { fillLine, opening, seedBooks } from './books-posting'
import { askOwner, ownerPractice } from './company-fixture'
import { openWorkspace } from './workspace'

async function startOpening(page: Page, prompt: boolean) {
  if (prompt) await askOwner(page, 'Open balances on 2026-04-01 debit 1100 1000 credit 3000 1000')
  else {
    await openWorkspace(page, 'Books')
    await button(page, 'Entries').click()
    await button(page, 'Opening balances').press('Enter')
    await bookField(page, 'Posting date').fill('2026-04-01')
    await fillLine(page, 1, '1100', 'debit', '1000')
    await fillLine(page, 2, '3000', 'credit', '1000')
  }
  await expect(bookField(page, 'Posting date')).toHaveValue('2026-04-01')
  await expect(bookField(page, 'Account 1')).toHaveValue('1100')
  await expect(bookField(page, 'Account 2')).toHaveValue('3000')
  await expect(bookField(page, 'Side 1')).toHaveValue('debit')
  await expect(bookField(page, 'Side 2')).toHaveValue('credit')
  await expect(bookField(page, 'Amount 1')).toHaveValue(/^1000(?:\.00)?$/)
  await expect(bookField(page, 'Amount 2')).toHaveValue(/^1000(?:\.00)?$/)
}

async function correctOpening(page: Page) {
  await bookField(page, 'Narration').fill('Initial company balances')
  await bookField(page, 'Amount 2').fill('999.99')
  await button(page, 'Review changes').press('Enter')
  await expect(page.getByRole('alert')).toContainText(/balance/i)
  await expect(button(page, 'Confirm changes')).toHaveCount(0)
  await bookField(page, 'Amount 2').fill('1000.00')
  await button(page, 'Review changes').press('Enter')
  await expect(button(page, 'Confirm changes')).toBeEnabled()
}

async function checkPosting(page: Page) {
  const books = page.getByRole('main')
  for (const value of ['1100', '3000', '₹1,000.00', 'Initial company balances', 'fixture-owner']) {
    await expect(books).toContainText(value)
  }
}

for (const prompt of [false, true]) {
  test('ACC-003 balances the opening via ' + (prompt ? 'prompt' : 'keyboard'), async ({ page }) => {
    const width = prompt ? 320 : 1280
    await page.setViewportSize({ width, height: 800 })
    await ownerPractice(page, async store => {
      await seedBooks(store)
      await startOpening(page, prompt)
      await correctOpening(page)
      expect((await store.company.books()).revision).toBe(4)
      if (prompt) await recoverBook(page)
      else await confirmBook(page)
      await checkPosting(page)
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
      await page.reload()
      await askOwner(page, 'Show books history')
      await checkPosting(page)
      const { entries, revision } = await store.company.books()
      expect(revision).toBe(5)
      expect(entries[4]).toMatchObject({ revision, actor: 'fixture-owner', change: opening })
    })
  })
}
