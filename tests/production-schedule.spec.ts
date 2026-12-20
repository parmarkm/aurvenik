import { openWorkspace } from './workspace'
import { expect, test, type Page } from '@playwright/test'
import { defaultSettings } from '../shared/settings'
import { button, manual, preview, setup } from './batch-fixture'

async function savePlan(page: Page) {
  const { book } = await setup(page)
  await manual(page)
  await preview(page)
  await button(page, 'Save plan').click()
  await expect(button(page, 'View Plan #0001')).toBeVisible()
  const writes: unknown[] = []
  await page.route('**/api/batches/1/production', route => {
    const { expectedReadyAt, revision } = route.request().postDataJSON()
    writes.push({ expectedReadyAt, revision })
    book.plans[0].production = {
      expectedReadyAt: new Date(expectedReadyAt).toISOString(), revision: revision + 1,
      startedAt: '2026-12-29T10:00:00Z', updatedAt: '2026-12-29T10:00:00Z',
    }
    return route.fulfill({ json: book.plans[0] })
  })
  return writes
}

test('a prompt fills the ready time and manual entry can update it', async ({ page }) => {
  const writes = await savePlan(page)
  await button(page, 'Batch AI').click()
  await page.getByLabel('Batch instructions').fill('Start batch #1, ready 2026-12-29 16:30 IST')
  await button(page, 'Review suggestion').click()
  const ready = page.getByLabel('Expected ready time (IST)')
  await expect(ready).toHaveValue('2026-12-29T16:30')
  expect(writes).toEqual([])
  await expect(page.getByRole('region', { name: 'Stock to deduct' })).toContainText('450 g needed')
  await button(page, 'Start production').click()
  await expect(page.getByRole('region', { name: 'Production status' })).toContainText('In progress')
  await page.route('**/api/settings', route => route.fulfill({ json: defaultSettings }))
  await page.reload()
  await openWorkspace(page, 'Batches')
  await button(page, 'View Plan #0001').click()
  await ready.fill('2026-12-29T17:00')
  await button(page, 'Update ready time').click()
  await expect(page.getByRole('region', { name: 'Production status' })).toContainText(/5:00 pm/i)
  expect(writes).toEqual([
    { expectedReadyAt: '2026-12-29T16:30+05:30', revision: 0 },
    { expectedReadyAt: '2026-12-29T17:00+05:30', revision: 1 },
  ])
})

test('shortage reasons remain editable and refresh invalidates them before any write', async ({ page }) => {
  const writes = await savePlan(page)
  await page.route('**/api/inventory', route => route.fulfill({ json: { balances: [], revision: 'rev2' } }))
  await button(page, 'Batch AI').click()
  await page.getByLabel('Batch instructions').fill('Start batch 1 ready 2026-12-29 16:30 IST, stage Baking because Delivery expected')
  await button(page, 'Review suggestion').click()
  await expect(page.getByLabel('Production stage')).toHaveValue('Baking')
  const reason = page.getByLabel('Reason for proceeding')
  await expect(reason).toHaveValue('Delivery expected')
  await button(page, 'Refresh stock').click()
  await expect(reason).toHaveValue('')
  await expect(button(page, 'Start production')).toBeDisabled()
  await reason.fill('Checked delivery with supervisor')
  await expect(button(page, 'Start production')).toBeEnabled()
  expect(writes).toEqual([])
})
