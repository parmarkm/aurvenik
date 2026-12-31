import { randomUUID } from 'node:crypto'
import { expect, type Page } from '@playwright/test'
import { button } from '../batch-fixture'
import { openWorkspace } from '../workspace'

export async function ask(page: Page, request: string) {
  await button(page, 'Ask AI').click()
  await page.getByLabel('AI request').fill(request)
  await button(page, 'Ask').click()
  await expect(page.getByLabel('AI request')).toBeHidden()
}

async function account(page: Page, username: string, role: 'chef' | 'cashier') {
  const password = randomUUID()
  await button(page, 'Add account').click()
  await page.getByLabel('Username', { exact: true }).fill(username)
  await page.getByRole('combobox', { name: 'Role' }).selectOption(role)
  await page.getByLabel('New password', { exact: true }).fill(password)
  await page.getByLabel('Confirm password', { exact: true }).fill(password)
  await button(page, 'Review changes').click()
  await button(page, 'Confirm changes').click()
  await expect(page.getByRole('dialog')).toBeHidden()
  return { username, password }
}

export async function login(page: Page, user: { username: string; password: string }) {
  await page.getByLabel('Username', { exact: true }).fill(user.username)
  await page.getByLabel('Password', { exact: true }).fill(user.password)
  await button(page, 'Sign in').click()
  await expect(button(page, 'Workspaces')).toBeVisible()
}

export async function createOwner(owner: Page) {
  const password = randomUUID()
  await owner.getByLabel('Username', { exact: true }).fill('owner')
  await owner.getByLabel('New password', { exact: true }).fill(password)
  await owner.getByLabel('Confirm password', { exact: true }).fill(password)
  await button(owner, 'Create owner account').click()
  await expect(button(owner, 'Workspaces')).toBeVisible()
  return { username: 'owner', password }
}

export async function staff(owner: Page) {
  await createOwner(owner)
  await openWorkspace(owner, 'Staff')
  const chef = await account(owner, 'baker', 'chef')
  const cashier = await account(owner, 'barista', 'cashier')
  await openWorkspace(owner, 'Night close')
  await owner.getByText('Close settings', { exact: true }).click()
  await owner.getByLabel('Trading-day cutoff').fill('02:00')
  await owner.getByLabel('Designated second signer').selectOption('owner')
  await button(owner, 'Save close settings').click()
  await expect(owner.getByText(/You are the designated signer/)).toBeVisible()
  return { chef, cashier }
}

export async function addLoaf(owner: Page, barcode = '00123456') {
  await openWorkspace(owner, 'Menu items')
  await button(owner, 'Add item').click()
  const editor = owner.getByRole('dialog')
  await editor.getByLabel('Item name').fill('Practice Loaf')
  await editor.getByLabel('Category').fill('Bakery')
  await editor.getByLabel('Price (₹)').fill('60')
  await editor.getByLabel('Barcode').fill(barcode)
  await button(owner, 'Save item').click()
  await expect(editor).toBeHidden()
}

async function recipe(chef: Page) {
  await openWorkspace(chef, 'Recipes')
  await button(chef, 'Practice Loaf recipe').click()
  await button(chef, 'Create recipe').click()
  await chef.getByLabel('Ingredient 1', { exact: true }).fill('Flour')
  await chef.getByLabel('Grams 1').fill('500')
  await button(chef, 'Add ingredient').click()
  await chef.getByLabel('Ingredient 2', { exact: true }).fill('Water')
  await chef.getByLabel('Grams 2').fill('300')
  await button(chef, 'Review recipe').click()
  await button(chef, 'Save recipe').click()
  await expect(chef.getByText('Recipe saved.')).toBeVisible()
}

async function amend(chef: Page, request: string) {
  await ask(chef, request)
  await button(chef, 'Review recipe').click()
  await button(chef, 'Save change').click()
  await expect(chef.getByRole('dialog')).toBeHidden()
}

export async function prepare(chef: Page) {
  await recipe(chef)
  await amend(chef, 'Set recipe yield for Practice Loaf to 10 units')
  await amend(chef, 'Set packaging for Practice Loaf to 1 Bread bag per unit')
  for (const [amount, name] of [['750 g', 'Flour'], ['500 g', 'Water'], ['12 units', 'Bread bag']]) {
    await ask(chef, 'Receive ' + amount + ' of ' + name)
    await expect(chef.getByLabel('Material name')).toHaveValue(name)
    await button(chef, 'Confirm receipt').click()
    await expect(chef.getByText(name + ' receipt recorded.')).toBeVisible()
  }
}

export async function start(chef: Page) {
  await openWorkspace(chef, 'Batches')
  await button(chef, 'Plan batch').click()
  await chef.getByLabel('Menu item', { exact: true }).selectOption({ label: 'Practice Loaf' })
  await expect(chef.getByLabel('Packets')).toHaveValue('10')
  await chef.getByLabel('Expiry after (days)').fill('1')
  await button(chef, 'Review plan').click()
  await button(chef, 'Save plan').click()
  await expect(button(chef, 'View Plan #0001')).toBeVisible()
  await ask(chef, 'Start batch #1, ready 2026-12-15 09:30 IST')
  await expect(chef.getByLabel('Expected ready time (IST)')).toHaveValue('2026-12-15T09:30')
  await button(chef, 'Start production').click()
  // The selector already contains “In progress” before the save returns.
  const status = chef.getByLabel('Production status')
  await expect(status).toContainText('In progress · Expected')
  await expect(status).toContainText('Stock deducted for 10 units')
}
