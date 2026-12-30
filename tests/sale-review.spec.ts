import { resolve } from 'node:path'
import { randomUUID } from 'node:crypto'
import fastifyStatic from '@fastify/static'
import { expect, test, type Page } from '@playwright/test'
import { buildSignedInApp } from './fixture-app'
import { openStore } from '../server/store'
import { button } from './batch-fixture'
import { openWorkspace } from './workspace'

async function ask(page: Page, text: string) {
  await button(page, 'Ask AI').click()
  await page.getByLabel('AI request').fill(text)
  await button(page, 'Ask').click()
}

async function practice(page: Page, width: number) {
  const store = await openStore(undefined, undefined, true)
  const app = buildSignedInApp(store)
  const sent: string[] = []
  const models: string[] = []
  page.on('request', r => {
    if (r.url().endsWith('/api/recipes/sale-approval')) sent.push(r.postDataJSON().operationId)
    if (r.url().includes('/api/assistant/recipe')) models.push(r.url())
  })
  if (width === 375) await store.recipes.save({
    productId: 'coffee', menuRevision: 0, operationId: randomUUID(), revision: 1,
    change: { action: 'packaging', packaging: [{ name: 'Cup', units: 1 }] },
  })
  await app.register(fastifyStatic, { root: resolve('dist') })
  await page.setViewportSize({ width, height: 768 })
  await page.goto(await app.listen({ host: '127.0.0.1', port: 0 }))
  return { store, sent, models, close: async () => { await app.close(); await store.close() } }
}

async function manualCancellation(page: Page, width: number) {
  await openWorkspace(page, 'Recipes')
  if (width === 375) await page.getByLabel('Menu item', { exact: true }).selectOption('coffee')
  else await page.getByRole('button', { name: /Cappuccino/ }).first().click()
  await button(page, 'Sale review').click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('pending')
  await expect(dialog).toContainText('Coffee beans')
  await button(page, 'Review for sale').click()
  await expect(button(page, 'Confirm approval')).toBeDisabled()
  await button(page, 'Cancel').click()
}

async function approveFromPrompt(page: Page, width: number) {
  const dialog = page.getByRole('dialog')
  if (width === 375) await ask(page, 'Prepare Cappuccino for sale approval.')
  else {
    await ask(page, 'Show the sale review for Cappuccino.')
    await button(page, 'Review for sale').click()
  }
  const box = dialog.getByRole('checkbox')
  await expect(box).toHaveAccessibleName(width === 375 ? /listed packaging/ : 'None required')
  await box.press('Space')
  expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true)
  await button(page, 'Confirm approval').press('Enter')
  await expect(dialog).toContainText('Decision recorded')
  await expect(dialog).toContainText('approved')
  await button(page, 'Done').click()
}

for (const width of [375, 1280]) {
  test('OB-02C-P03 local prompts and manual approval, cancellation and withdrawal at ' + width, async ({ page }) => {
    test.setTimeout(90000)
    const { sent, models, close } = await practice(page, width)
    try {
      await manualCancellation(page, width)
      const dialog = page.getByRole('dialog')
      expect(sent).toEqual([])
      await approveFromPrompt(page, width)
      if (width === 375) await ask(page, 'Review withdrawing Cappuccino from sale.')
      else {
        await button(page, 'Sale review').click()
        await button(page, 'Withdraw clearance').click()
      }
      await expect(button(page, 'Confirm withdrawal')).toBeDisabled()
      await page.getByLabel('Withdrawal reason').fill('Change packaging')
      await button(page, 'Confirm withdrawal').click()
      await expect(dialog).toContainText('revoked')
      await dialog.getByText('Decision history (2)').click()
      await expect(dialog).toContainText('Change packaging')
      expect(sent).toHaveLength(2)
      expect(models).toEqual([])
    } finally { await close() }
  })
}

test('OB-02C-P02/P04 refusal after concurrent edit, then retry a lost response under the same ID', async ({ page }) => {
  test.setTimeout(90000)
  const { store, sent, close } = await practice(page, 1280)
  try {
    await ask(page, 'Prepare Cappuccino for sale approval')
    const dialog = page.getByRole('dialog')
    await dialog.getByRole('checkbox').check()
    await store.recipes.save({ operationId: randomUUID(), productId: 'coffee', menuRevision: 0, revision: 1,
      change: { action: 'yield', units: 2 } })
    await button(page, 'Confirm approval').click()
    await expect(dialog.getByRole('alert')).toContainText('review changed')
    await button(page, 'Cancel').click()
    await button(page, 'Refresh recipes').click()
    await ask(page, 'Prepare Cappuccino for sale approval')
    await expect(dialog).toContainText('Version 2')
    await dialog.getByRole('checkbox').check()
    await loseReply(page)
    await button(page, 'Confirm approval').click()
    await button(page, 'Retry decision').click()
    await expect(dialog).toContainText('Decision history (1)')
    expect(sent).toHaveLength(3)
    expect(sent[1]).toBe(sent[2])
  } finally { await close() }
})

async function loseReply(page: Page) {
  await page.route('**/api/recipes/sale-approval', async route => {
    const response = await route.fetch()
    expect(response.status()).toBe(200)
    await route.abort()
  }, { times: 1 })
}

test('OB-02C-P03 Owner can withdraw clearance after archiving the item', async ({ page }) => {
  test.setTimeout(90000)
  const { store, close } = await practice(page, 375)
  try {
    await approveFromPrompt(page, 375)
    const product = (await store.menu.read()).products.find(item => item.id === 'coffee')!
    await store.menu.save({ operationId: randomUUID(), revision: 0, product: { ...product, active: false } })
    await button(page, 'Refresh recipes').click()
    await page.getByText('Sale reviews for archived or resale items').click()
    await button(page, 'Cappuccino · coffee').click()
    await button(page, 'Withdraw clearance').click()
    await page.getByLabel('Withdrawal reason').fill('Menu retired')
    await button(page, 'Confirm withdrawal').click()
    await expect(page.getByRole('dialog')).toContainText('revoked')
  } finally { await close() }
})
