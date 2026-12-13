import { expect, test } from '@playwright/test'
import { button, manual, preview, setup } from './batch-fixture'

test('a completion prompt opens the batch form and waits for confirmation', async ({ page }) => {
  const { book } = await setup(page)
  await manual(page)
  await preview(page)
  await button(page, 'Save plan').click()
  await expect(button(page, 'View Plan #0001')).toBeVisible()
  const writes: number[] = []
  await page.route('**/api/batches/1/output', route => {
    const { quantity } = route.request().postDataJSON()
    writes.push(quantity)
    book.plans[0].output = { quantity, manufactured: book.today, expiry: book.plans[0].expiry }
    return route.fulfill({ json: book.plans[0] })
  })
  await button(page, 'Batch AI').click()
  await page.getByLabel('Batch instructions').fill('Record 8 units completed for batch 1')
  await button(page, 'Review suggestion').click()
  await expect(page.getByLabel('Actual units produced')).toHaveValue('8')
  expect(writes).toEqual([])
  await button(page, 'Confirm output').click()
  await expect(page.getByRole('dialog')).toContainText('8 produced in the bakery')
  expect(writes).toEqual([8])
})
