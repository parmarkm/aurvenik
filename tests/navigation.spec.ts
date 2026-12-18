import { expect, test } from '@playwright/test'
import { button } from './batch-fixture'
import { openWorkspace } from './workspace'

test('the counter leads with sales and a keyboard-accessible workspace drawer', async ({ page }) => {
  await page.goto('/')
  await expect(button(page, 'Point of sale')).toHaveAttribute('aria-pressed', 'true')
  await expect(button(page, 'Add Cappuccino')).toBeVisible()
  await expect(button(page, 'Settings')).toHaveCount(0)
  const trigger = button(page, 'Workspaces')
  await trigger.press('Enter')
  const drawer = page.getByRole('dialog', { name: 'Workspaces' })
  await expect(drawer).toContainText('fixture-owner · Owner')
  await expect(drawer).toContainText(/Aurvenik v[0-9]+[.][0-9]+[.][0-9]+/)
  for (const name of ['Dashboard', 'Sales', 'Night close', 'Batches', 'Inventory management', 'Recipes', 'Menu items', 'Staff', 'Settings']) {
    await expect(button(page, name)).toBeVisible()
  }
  await page.keyboard.press('Escape')
  await expect(drawer).toBeHidden()
  await expect(trigger).toBeFocused()
  await openWorkspace(page, 'Night close')
  await expect(page.getByText(/Night close needs two active accounts with counter access/)).toBeVisible()
  await expect(button(page, 'Submit for second sign-off')).toBeDisabled()
  await page.getByText('Close settings', { exact: true }).click()
  await expect(page.getByLabel('Designated second signer')).toHaveCount(0)
  await trigger.click()
  await expect(button(page, 'Night close')).toHaveAttribute('aria-pressed', 'true')
})

test('a phone returns to the same cart, order type and filtered menu', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 650 })
  await page.goto('/')
  await button(page, 'Drinks').click()
  await page.getByLabel('Search menu').fill('capp')
  await button(page, 'Add Cappuccino').click()
  await page.getByRole('button', { name: /View order/ }).click()
  await button(page, 'Takeaway').click()
  await openWorkspace(page, 'Inventory management')
  await expect(button(page, 'Point of sale')).toContainText('1')
  await expect(page.locator('.app-header')).toBeInViewport()
  await button(page, 'Point of sale').click()
  await expect(button(page, 'Takeaway')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('complementary')).toContainText('₹120')
  await button(page, 'Back to menu').click()
  await expect(page.getByLabel('Search menu')).toHaveValue('capp')
  await expect(button(page, 'Drinks')).toHaveAttribute('aria-pressed', 'true')
})
