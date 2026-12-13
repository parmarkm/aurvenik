import { expect, type Page } from '@playwright/test'

export async function openWorkspace(page: Page, name: string) {
  await page.getByRole('button', { name: 'Workspaces', exact: true }).click()
  const drawer = page.getByRole('dialog', { name: 'Workspaces' })
  await drawer.getByRole('button', { name, exact: true }).click()
  await expect(drawer).toBeHidden()
}
