import { expect, test, type Page } from '@playwright/test'
import { button } from './batch-fixture'
import { bookField, confirmBook, recoverBook } from './books-fixture'
import { askOwner, ownerPractice } from './company-fixture'
import { prepareSites } from './sites-fixture'
import { openWorkspace } from './workspace'

const april = { kind: 'period', start: '2026-04-01', end: '2026-04-30' }
const may = { kind: 'period', start: '2026-05-01', end: '2026-05-31' }

async function enterPeriod(page: Page, start: string, end: string) {
  await button(page, 'Add period').press('Enter')
  await bookField(page, 'Start date').fill(start)
  await bookField(page, 'End date').fill(end)
}

async function reviewApril(page: Page, prompt: boolean) {
  if (prompt) await askOwner(page, 'Open accounting period from 2026-04-01 to 2026-04-30')
  else {
    await openWorkspace(page, 'Books')
    await button(page, 'Periods').click()
    await enterPeriod(page, april.start, april.end)
  }
  await expect(bookField(page, 'Start date')).toHaveValue(april.start)
  await expect(bookField(page, 'End date')).toHaveValue(april.end)
  await button(page, 'Review changes').press('Enter')
  await expect(button(page, 'Confirm changes')).toBeEnabled()
}

async function correctOverlap(page: Page) {
  await enterPeriod(page, april.end, may.end)
  await button(page, 'Review changes').click()
  await expect(page.getByRole('alert')).toContainText(/overlap/i)
  await expect(button(page, 'Confirm changes')).toHaveCount(0)
  await bookField(page, 'Start date').fill(may.start)
  await button(page, 'Review changes').press('Enter')
  await confirmBook(page)
}

for (const prompt of [false, true]) {
  test('ACC-002 opens adjacent periods via ' + (prompt ? 'prompt' : 'keyboard'), async ({ page }) => {
    const width = prompt ? 320 : 1280
    await page.setViewportSize({ width, height: 800 })
    await ownerPractice(page, async store => {
      await prepareSites(store)
      const profile = await store.company.profile()
      const { settings } = await store.closing.view(false)
      await reviewApril(page, prompt)
      await button(page, 'Cancel').click()
      expect((await store.company.books()).entries).toEqual([])
      await reviewApril(page, prompt)
      if (prompt) await recoverBook(page)
      else await confirmBook(page)
      await correctOverlap(page)
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
      await askOwner(page, 'Show books history')
      await expect(page.getByRole('main')).toContainText('fixture-owner')
      expect(await store.company.books()).toMatchObject({
        revision: 2, entries: [{ change: april }, { change: may }],
      })
      expect(await store.company.profile()).toEqual(profile)
      expect((await store.closing.view(false)).settings).toEqual(settings)
    })
  })
}
