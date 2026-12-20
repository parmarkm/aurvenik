import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import { button } from './batch-fixture'
import { askOwner } from './company-fixture'
import { field, owner, type Team } from './employee-fixture'
import { choice, dialog, supplyPractice } from './supply-fixture'

async function createReviewer({ store }: Team) {
  const password = randomUUID()
  const directory = await store.directory.read()
  await store.directory.save({
    username: 'chef', role: 'executive-chef', active: true, password,
    operationId: randomUUID(), revision: directory.revision,
  }, owner)
  const book = await store.workforce.read()
  await store.workforce.save({
    id: randomUUID(), revision: book.revision, directoryRevision: book.directory.revision, companyId: book.company!.id,
    change: { kind: 'employee', employee: {
      code: 'E01', name: 'Sample Chef', job: 'Chef', active: true, username: 'chef', duties: ['materialReceipt'],
    } },
  }, owner)
  return password
}

async function switchAccount(page: Page, username: string, password: string) {
  await button(page, 'Switch account').click()
  await choice(page, 'Account').selectOption(username)
  await field(page, 'Password').fill(password)
  await button(page, 'Switch and continue').click()
  await expect(page.getByTitle(username + (username === owner ? ' · Owner' : ' · Executive Chef'))).toBeVisible()
}

async function requested(page: Page, active: boolean) {
  await askOwner(page, (active ? 'Enable' : 'Disable') + ' recipe trials for employee E01')
  await expect(field(page, 'Recipe trials')).toBeChecked({ checked: active })
  await expect(field(page, 'Receive materials')).toBeChecked()
  await button(page, 'Review employee').click()
  await expect(dialog(page)).toContainText('Recipe trials · BAK')
  await button(page, 'Confirm employee').click()
  await expect(button(page, 'Review access E01')).toBeVisible()
}

async function deniedInRecipes(page: Page) {
  await field(page, 'Recipe instructions').fill('Prepare version V005 for production approval.')
  await button(page, 'Review suggestion').click()
  await expect(page.getByRole('main').getByRole('alert')).toContainText('cannot perform')
  await expect(field(page, 'Recipe package')).toBeVisible()
}

test('P05-A recipe duty can be granted and removed separately from material receipts', async ({ page }) => {
  await supplyPractice(page, async team => {
    const password = await createReviewer(team)
    const url = new URL('/api/studio', page.url()).href
    await requested(page, true)
    await switchAccount(page, 'chef', password)
    await askOwner(page, 'Check my R04 upload')
    await expect(field(page, 'Recipe package')).toBeVisible()
    expect((await page.request.get(url)).status()).toBe(200)
    await deniedInRecipes(page)
    await switchAccount(page, owner, team.password)
    await requested(page, false)
    await switchAccount(page, 'chef', password)
    expect((await page.request.get(url)).status()).toBe(403)
    await button(page, 'Ask AI').click()
    await field(page, 'AI request').fill('Check my R04 upload')
    await button(page, 'Ask').click()
    await expect(dialog(page).getByRole('alert')).toContainText('cannot perform')
    await button(page, 'Close').click()
    await askOwner(page, 'Show site stock')
    await expect(button(page, 'Receive delivery')).toBeVisible()
  })
})
