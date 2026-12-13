import { openWorkspace } from './workspace'
import { expect, test } from '@playwright/test'
import { button, manual, preview, setup } from './batch-fixture'

test('receive a partial batch by scan and recover a lost response after reload', async ({ page }) => {
  const { book } = await setup(page)
  await manual(page)
  await preview(page)
  await button(page, 'Save plan').click()
  await expect(button(page, 'View Plan #0001')).toBeVisible()
  book.plans[0].output = { quantity: 10, manufactured: book.today, expiry: book.plans[0].expiry }
  await page.route('**/api/batches/1/dispatches', route => {
    const input = route.request().postDataJSON()
    expect(input.quantity).toBe(8)
    book.plans[0].dispatches = [{ ...input, dispatchedAt: book.today + 'T08:00:00Z' }]
    return route.fulfill({ json: book.plans[0] })
  })
  await page.reload()
  await openWorkspace(page, 'Batches')
  await button(page, 'View Plan #0001').click()
  await expect(button(page, 'Confirm outlet receipt')).toHaveCount(0)
  await page.getByLabel('Units sent to outlet').fill('8')
  await button(page, 'Confirm dispatch').click()
  await expect(page.getByRole('dialog')).toContainText('2 in bakery · 8 in transit · 0 received at outlet')
  await button(page, 'Done').click()
  const search = page.getByLabel('Search plans')
  await search.fill('P000001')
  await search.press('Enter')
  await expect(page.getByRole('dialog')).toContainText('2 in bakery · 8 in transit · 0 received at outlet')

  const calls: unknown[] = []
  await page.route('**/api/batches/1/receipts', route => {
    const input = route.request().postDataJSON()
    calls.push(input)
    book.plans[0].receipts = [{ ...input, fromDispatch: true, receivedAt: book.today + 'T09:00:00Z' }]
    return calls.length === 1 ? route.abort() : route.fulfill({ json: book.plans[0] })
  })
  await page.getByLabel('Units received at outlet').fill('7')
  await button(page, 'Confirm outlet receipt').click()
  await expect(button(page, 'Retry receipt')).toBeVisible()
  await page.reload()
  await openWorkspace(page, 'Batches')
  await button(page, 'View Plan #0001').click()
  await expect(page.getByRole('dialog')).toContainText('2 in bakery · 1 in transit · 7 received at outlet')
  await button(page, 'Retry receipt').click()
  await expect(button(page, 'Confirm outlet receipt')).toBeVisible()
  expect(calls).toEqual([calls[0], calls[0]])
})
