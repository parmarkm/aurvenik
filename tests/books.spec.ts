import { expect, test, type Page } from '@playwright/test'
import { button } from './batch-fixture'
import { bookField, confirmBook, fillAccount, recoverBook } from './books-fixture'
import { askOwner, ownerPractice } from './company-fixture'
import { prepareSites } from './sites-fixture'
import { openWorkspace } from './workspace'

const bank = { kind: 'account', code: '1100', name: 'Bank', category: 'asset' }
const capital = { kind: 'account', code: '3000', name: 'Capital', category: 'equity' }

test('ACC-001 needs a legal company before the chart can be started', async ({ page }) => {
  await ownerPractice(page, async store => {
    await openWorkspace(page, 'Books')
    await expect(page.getByText('Record the legal company in General first.')).toBeVisible()
    await expect(button(page, 'Add account')).toHaveCount(0)
    expect((await store.company.books()).entries).toEqual([])
  })
})

async function reviewBank(page: Page, prompt: boolean) {
  if (prompt) await askOwner(page, 'Add asset account 1100 Bank')
  else {
    await openWorkspace(page, 'Books')
    await fillAccount(page, bank.code, bank.name, bank.category)
  }
  await expect(bookField(page, 'Account code')).toHaveValue(bank.code)
  await expect(bookField(page, 'Account class')).toHaveValue(bank.category)
  await expect(bookField(page, 'Account name')).toHaveValue(bank.name)
  await bookField(page, 'Account name').fill('Temporary')
  await button(page, 'Review changes').press('Enter')
  await button(page, 'Edit draft').press('Enter')
  await bookField(page, 'Account name').fill(bank.name)
  await button(page, 'Review changes').press('Enter')
  await expect(button(page, 'Confirm changes')).toBeEnabled()
}

async function verifyChart(page: Page, width: number) {
  await page.reload()
  await askOwner(page, 'Show the chart of accounts')
  const books = page.getByRole('main')
  for (const { name, code } of [bank, capital]) {
    await expect(books).toContainText(code)
    await expect(books).toContainText(name)
  }
  await expect(books).not.toContainText('Temporary')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
  await button(page, 'History').click()
  await expect(books).toContainText('fixture-owner')
}

for (const prompt of [false, true]) {
  test('ACC-001 saves one account per approval via ' + (prompt ? 'prompt' : 'keyboard'), async ({ page }) => {
    const width = prompt ? 320 : 1280
    await page.setViewportSize({ width, height: 800 })
    await ownerPractice(page, async store => {
      const { company } = await prepareSites(store)
      await reviewBank(page, prompt)
      expect((await store.company.books()).entries).toEqual([])
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
      if (prompt) await recoverBook(page)
      else await confirmBook(page)
      if (prompt) await fillAccount(page, capital.code, capital.name, capital.category)
      else await askOwner(page, 'Add equity account 3000 Capital')
      await button(page, 'Review changes').press('Enter')
      await confirmBook(page)
      await verifyChart(page, width)
      expect(await store.company.books()).toMatchObject({
        company, revision: 2, entries: [{ change: bank }, { change: capital }],
      })
    })
  })
}
