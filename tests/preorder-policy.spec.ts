import { expect, test } from '@playwright/test'
import { practice, fits } from './billing-ui'
import { button } from './batch-fixture'
import { openWorkspace } from './workspace'
import { askOwner } from './company-fixture'
import { switchToBarista } from './employee-fixture'

test('OB-02D-02/08 · Owner settings and local prompt review share a policy at 375 px', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 790 })
  await practice(page, async ({ barista }) => {
    await openWorkspace(page, 'Settings')
    await button(page, 'Pre-orders').click()
    await expect(page.getByRole('heading', { name: 'Pre-order settings' })).toBeVisible()
    await page.locator('summary').filter({ hasText: 'Barista' }).click()
    await page.getByLabel('Barista · Book pickup', { exact: true }).check()
    await page.getByLabel('Postal PIN · Required').uncheck()
    await page.getByLabel('Reason for change').fill('Lunch shift')
    await button(page, 'Review settings').press('Enter')
    await expect(page.getByText('Barista · Allow Book pickup')).toBeVisible()
    await button(page, 'Confirm settings').click()
    await expect(page.getByRole('status').filter({ hasText: 'Settings saved' })).toBeVisible()
    await fits(page)
    await askOwner(page, 'Prepare a change to allow Barista final billing at this outlet')
    await page.getByLabel('Reason for change').fill('Evening shift')
    await button(page, 'Review settings').click()
    await expect(page.getByText('Barista · Allow Final billing')).toBeVisible()
    await button(page, 'Confirm settings').click()
    await expect(page.getByText('Settings saved · Revision 2')).toBeVisible()
    await switchToBarista(page, barista)
    await button(page, 'Workspaces').click()
    await expect(button(page, 'Settings')).toHaveCount(0)
  })
})
