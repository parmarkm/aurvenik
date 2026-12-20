import { expect, test, type Page } from '@playwright/test'
import { button } from './batch-fixture'
import { bookField, confirmBook } from './books-fixture'
import { seedChange, seedOpening } from './books-posting'
import { askOwner, ownerPractice } from './company-fixture'

async function multiLine(page: Page) {
  await askOwner(page, 'Create journal on 2026-04-06 debit 5000 125.50 debit 5010 25 credit 1100 150.51 narration Supplies')
  await expect(bookField(page, 'Side 2')).toHaveValue('debit')
  await expect(bookField(page, 'Account 3')).toHaveValue('1100')
  await expect(bookField(page, 'Narration')).toHaveValue('Supplies')
  await button(page, 'Review changes').click()
  await expect(page.getByRole('alert')).toContainText('balance exactly')
  await bookField(page, 'Amount 3').fill('150.50')
  await button(page, 'Review changes').click()
  await expect(button(page, 'Confirm changes')).toBeVisible()
}

async function explanation(page: Page) {
  await askOwner(page, 'Explain ledger account 1100 for period starting 2026-04-01')
  const account = button(page, 'View entries for 1100')
  await expect(account).toHaveAttribute('aria-expanded', 'true')
  const statement = page.getByRole('main')
  await expect(statement).toContainText('Bank started at ₹1,000.00 Dr')
  await expect(statement).toContainText('closing balance to ₹849.50 Dr')
  await expect(statement).toContainText('Supplies')
  await account.click()
  await expect(statement).not.toContainText('Supplies')
  await account.click()
  await expect(statement).toContainText('Supplies')
  await askOwner(page, 'Explain ledger account 9999 for period starting 2026-04-01')
  await expect(page.getByRole('alert')).toContainText('Account 9999')
}

test('P02-A Books shares the reviewed editor, exact calculations and source history while the model is offline', async ({ page }) => {
  await ownerPractice(page, async store => {
    await seedOpening(store)
    await seedChange(store, { kind: 'account', code: '5010', name: 'Delivery', category: 'expense' })
    const before = await store.company.books()
    await multiLine(page)
    expect(await store.company.books()).toEqual(before)
    await confirmBook(page)
    const posted = await store.company.books()
    expect(posted.revision).toBe(before.revision + 1)
    await explanation(page)
    await askOwner(page, 'Reverse entry 7 on 2026-04-07 reason Duplicate')
    await expect(page.getByLabel('Reversal date')).toHaveValue('2026-04-07')
    await expect(page.getByLabel('Reason')).toHaveValue('Duplicate')
    await button(page, 'Cancel').click()
    await askOwner(page, 'Lock accounting period starting 2026-04-01 reason Checked')
    await expect(page.getByLabel('Reason')).toHaveValue('Checked')
    await button(page, 'Cancel').click()
    expect(await store.company.books()).toEqual(posted)
  })
})

test('P02-A AI settings requests stage a choice without contacting a model or saving', async ({ page }) => {
  await ownerPractice(page, async store => {
    const before = await store.settings.read()
    await askOwner(page, 'Test AI workflows')
    await expect(button(page, 'Run all checks')).toBeVisible()
    await askOwner(page, 'Disable AI')
    await expect(button(page, 'Save changes')).toBeDisabled()
    await button(page, 'Disable AI in draft').click()
    const toggle = page.getByRole('switch', { name: 'Enable AI' })
    await expect(toggle).toHaveAttribute('aria-checked', 'false')
    const field = page.getByLabel('AI settings instructions')
    await field.fill('Disable AI')
    await field.press('Enter')
    await expect(page.getByText('AI is already disabled in this draft.')).toBeVisible()
    await button(page, 'Discard').click()
    await expect(toggle).toHaveAttribute('aria-checked', 'true')
    expect(await store.settings.read()).toEqual(before)
  })
})
