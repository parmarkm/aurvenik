import { expect, test, type Page } from '@playwright/test'
import { button } from './batch-fixture'
import { bookField, confirmBook, recoverBook } from './books-fixture'
import { fillLine, journal, seedChange, seedOpening } from './books-posting'
import { askOwner, ownerPractice } from './company-fixture'
import { openWorkspace } from './workspace'

async function reviewJournal(page: Page, prompt: boolean) {
  if (prompt) await askOwner(page, 'Create journal on 2026-04-06 debit 5000 125.50 credit 1100 125.50')
  else {
    await openWorkspace(page, 'Books')
    await button(page, 'Entries').click()
    await button(page, 'New journal').press('Enter')
    await bookField(page, 'Posting date').fill('2026-04-06')
    await fillLine(page, 1, '5000', 'debit', '125.50')
    await fillLine(page, 2, '1100', 'credit', '125.50')
  }
  await bookField(page, 'Narration').fill('Packaging purchase')
  await button(page, 'Review changes').press('Enter')
  await expect(button(page, 'Confirm changes')).toBeEnabled()
  await expect(page.getByRole('main')).toContainText('₹125.50')
}

for (const prompt of [false, true]) {
  test('ACC-004 posts exact paise via ' + (prompt ? 'prompt' : 'keyboard'), async ({ page }) => {
    const width = prompt ? 320 : 1280
    await page.setViewportSize({ width, height: 800 })
    await ownerPractice(page, async store => {
      await seedOpening(store)
      const sales = await store.today()
      const { stock } = (await store.closing.view(false)).preview
      await reviewJournal(page, prompt)
      if (prompt) await recoverBook(page)
      else await confirmBook(page)
      const main = page.getByRole('main')
      for (const detail of ['Packaging purchase', '5000', '1100', '₹125.50', 'fixture-owner']) {
        await expect(main).toContainText(detail)
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
      const { entries, revision } = await store.company.books()
      expect(revision).toBe(6)
      expect(entries[5]).toMatchObject({ revision, actor: 'fixture-owner', change: journal })
      expect(await store.today()).toEqual(sales)
      expect((await store.closing.view(false)).preview.stock).toEqual(stock)
    })
  })
}

test('ACC-004 a competing change invalidates a reviewed journal', async ({ page }) => {
  await ownerPractice(page, async store => {
    await seedOpening(store)
    await reviewJournal(page, true)
    await seedChange(store, { kind: 'period', start: '2026-05-01', end: '2026-05-31' })
    const expected = await store.company.books()
    await button(page, 'Confirm changes').click()
    await expect(button(page, 'Reload books')).toBeVisible()
    await expect(button(page, 'Confirm changes')).toHaveCount(0)
    await button(page, 'Reload books').click()
    await expect(button(page, 'Entries')).toBeVisible()
    expect(await store.company.books()).toEqual(expected)
  })
})
