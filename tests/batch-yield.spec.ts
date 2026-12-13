import { expect, test } from '@playwright/test'
import { button, manual, setup } from './batch-fixture'

test('a plan preview and saved ticket show scaled ingredient requirements', async ({ page }) => {
  await setup(page, false, 8)
  await manual(page)
  await button(page, 'Review plan').click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('recipe yield of 8')
  await expect(dialog).toContainText('563 g')
  await expect(dialog).toContainText('300 g')
  await button(page, 'Save plan').click()
  await button(page, 'View Plan #0001').click()
  await expect(dialog).toContainText('563 g')
})
