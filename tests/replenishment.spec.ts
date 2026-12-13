import { openWorkspace } from './workspace'
import { expect, test } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { button, draft, ingredients, setup } from './batch-fixture'

test('the cashier requests a batch from POS and the bakery sees it in Batches', async ({ page }) => {
  const { book, menu } = await setup(page)
  const plan = {
    ...draft, operationId: randomUUID(), number: 1, name: 'Sourdough Loaf', ingredients, expiry: '2027-01-05',
    output: { quantity: 10, manufactured: draft.manufactured, expiry: '2027-01-05' },
  }
  book.plans.push(plan)
  const stock = { bread: { bakery: 10, outlet: 0, batches: [{ number: 1, bakery: 10, outlet: 0 }] } }
  await page.route('**/api/menu', route => route.fulfill({ json: { ...menu, stock } }))
  await page.route('**/api/batches/1/replenishments', route => {
    const input = route.request().postDataJSON()
    expect(input.quantity).toBe(2)
    const entry = { ...input, requestedAt: book.today + 'T08:00:00Z', sent: 0 }
    book.plans[0].replenishments = [entry]
    return route.fulfill({ json: entry })
  })
  await page.reload()
  await button(page, 'Request replenishment').click()
  await page.getByRole('combobox', { name: 'Batch', exact: true }).selectOption('1')
  await page.getByLabel('Units to request from bakery').fill('2')
  await button(page, 'Send replenishment request').click()
  await expect(page.getByRole('status')).toContainText('Request recorded for the bakery')
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  await openWorkspace(page, 'Batches')
  await button(page, 'Sourdough Loaf · Plan #0001 · 2 requested').click()
  await expect(page.getByRole('dialog')).toContainText('2 requested · 0 dispatched · 2 pending')
  await expect(page.getByRole('dialog')).toContainText('10 in bakery · 0 in transit · 0 received at outlet')
})
