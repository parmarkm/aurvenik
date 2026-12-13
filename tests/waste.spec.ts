import { openWorkspace } from './workspace'
import { expect, test } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { button, draft, ingredients, setup } from './batch-fixture'
import type { BatchPlan } from '../shared/batches'

test('an outlet waste report needs a photo and can be approved from the review queue', async ({ page }) => {
  const { book } = await setup(page)
  const plan: BatchPlan = {
    ...draft, operationId: randomUUID(), number: 1, name: 'Sourdough Loaf', ingredients, expiry: '2027-01-05',
    output: { quantity: 10, manufactured: draft.manufactured, expiry: '2027-01-05' },
  }
  book.plans.push(plan)
  await page.route('**/api/batches/1/waste/outlet', route => {
    const { photo, ...details } = route.request().postDataJSON()
    expect(photo).toMatch(/^iVBORw0KGgo/)
    plan.waste = [{ ...details, location: 'outlet', status: 'pending', reportedAt: book.today, reportedBy: 'cashier' }]
    return route.fulfill({ json: plan.waste[0] })
  })
  await page.route('**/api/batches/1/waste/*/decision', route => {
    expect(route.request().postDataJSON()).toEqual({ decision: 'approved' })
    plan.waste![0] = { ...plan.waste![0], status: 'approved', decidedBy: 'owner' }
    return route.fulfill({ json: plan.waste![0] })
  })
  await page.reload()
  await openWorkspace(page, 'Batches')
  await button(page, 'Batch AI').click()
  await page.getByLabel('Batch instructions').fill('Report 2 units as waste from batch 1')
  await button(page, 'Review suggestion').click()
  await expect(page.getByLabel('Waste quantity')).toHaveValue('2')
  await page.getByLabel('Reason', { exact: true }).fill('Damaged in packaging')
  await expect(button(page, 'Submit waste for review')).toBeDisabled()
  await page.getByLabel('Waste photo', { exact: true }).setInputFiles('public/branding/nuark.png')
  await button(page, 'Submit waste for review').click()
  await expect(page.getByRole('dialog')).toContainText('0 approved · 2 awaiting review')
  await button(page, 'Done').click()
  await button(page, 'Review waste · Sourdough Loaf · Plan #0001').click()
  await button(page, 'Approve waste').click()
  await expect(page.getByRole('dialog')).toContainText('2 approved · 0 awaiting review')
})
