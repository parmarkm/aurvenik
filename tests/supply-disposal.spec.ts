import { expect, test } from '@playwright/test'
import { button } from './batch-fixture'
import { askOwner } from './company-fixture'
import { field } from './employee-fixture'
import { book, choice, confirm, delivery, dialog, review, supplyPractice } from './supply-fixture'

test('PUR-05 an inventory prompt holds a fractional delivery for manual approval', async ({ page }) => {
  await supplyPractice(page, async team => {
    await delivery(page, 'TINY', '501 mg', true)
    await review(page)
    await confirm(page, 'Receive delivery')
    const lot = (await book(team)).lots[0]
    await askOwner(page, 'Dispose 501 mg of Wheat flour because contaminated')
    await expect(field(page, 'Disposal quantity (g)')).toHaveValue('0.501')
    await choice(page, 'Supplier lot').selectOption(lot.receiptId)
    await expect(dialog(page)).toContainText('Site lot LOT-TINY')
    await button(page, 'Confirm disposal report').click()
    await button(page, 'Approve').click()
    await expect(dialog(page)).toContainText('Site lot LOT-TINY · 0.501 g')
    expect((await book(team)).lots).toMatchObject([{ available: 0, remaining: 501 }])
    await button(page, 'Confirm approval').click()
    await expect(page.getByText('Report approved.')).toBeVisible()
    expect((await book(team)).lots).toMatchObject([{ available: 0, remaining: 0, unbilled: 501 }])
  })
})
