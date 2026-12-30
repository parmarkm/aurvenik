import { randomUUID } from 'node:crypto'
import { stockLatte, approveRecipe } from './cleared-sale'
import { expect, test, type Page } from '@playwright/test'
import { button } from './batch-fixture'
import { choice, fits, main, practice } from './billing-ui'
import { askOwner } from './company-fixture'
import { field, switchToBarista } from './employee-fixture'
import { openWorkspace } from './workspace'

const path = '**/api/company/billing/pos'
const address = '12 Bakery Road'
const licence = '12345678901234'

async function configure(page: Page) {
  await field(page, 'Supplier address').fill(address)
  await field(page, 'FSSAI number (optional)').fill(licence)
  await expect(main(page)).toContainText('No eligible rule')
  await button(page, 'Select single matches').click()
  await fits(page)
  await button(page, 'Review formats').press('Enter')
  await expect(button(page, 'Approve POS billing')).toBeVisible()
}

async function checkLayouts(page: Page) {
  const preview = page.locator('.pos-preview')
  for (const format of ['Thermal', 'A4']) {
    await button(page, format).click()
    for (const value of [address, licence, '27ABCDE1234F1Z5', 'Cappuccino', '₹114.29', '₹2.86', '₹2.85']) {
      await expect(preview).toContainText(value)
    }
    await expect(preview).not.toContainText('TI/2026/')
    await expect(preview.locator('[data-print-ticket],[data-print-invoice]')).toHaveCount(0)
    await fits(page)
  }
  await choice(page, 'Sample item').selectOption({ label: 'Iced Latte' })
  await expect(preview).toContainText('Bill of supply')
}

async function approveWithRetry(page: Page) {
  await askOwner(page, 'Configure POS billing')
  await configure(page)
  await checkLayouts(page)
  const ids: string[] = []
  await page.route(path, async route => {
    if (route.request().method() !== 'PUT') return route.continue()
    ids.push(route.request().postDataJSON().id)
    if (ids.length > 1) return route.continue()
    expect((await route.fetch()).ok()).toBe(true)
    await route.abort('connectionreset')
  })
  await button(page, 'Approve POS billing').click()
  await button(page, 'Retry approval').click()
  await expect(main(page)).toContainText('Active · v1')
  expect(ids[0]).toBeTruthy()
  expect(ids).toEqual([ids[0], ids[0]])
  await page.unroute(path)
}

async function confirmCash(page: Page) {
  await button(page, 'Charge').click()
  await button(page, 'Confirm cash').click()
  await expect(page.getByRole('dialog')).toContainText('Payment complete')
}

test('POS-01/02/03/05/06 · approve once on mobile and issue immediately at a staff counter', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 790 })
  await practice(page, async ({ read, store, barista }) => {
    await approveWithRetry(page)
    expect((await read()).revision).toBe(1)
    expect((await store.today()).count).toBe(0)
    await store.settings.write('receipt', { footer: 'Unapproved text', showContact: true })
    await page.setViewportSize({ width: 1280, height: 840 })
    await switchToBarista(page, barista)
    await button(page, 'Add Cappuccino').click()
    await confirmCash(page)
    const paper = page.getByRole('dialog')
    await expect(paper).toContainText('TI/2026/000001')
    await expect(paper).not.toContainText('Unapproved text')
    await button(page, 'View invoice').click()
    await expect(paper).toContainText(licence)
    await expect(paper).toContainText('TI/2026/000001')
    const { rows, unbilled } = await read()
    expect(rows[1]).toMatchObject({ actor: 'sam', receipt: 1, amount: 12000 })
    expect(unbilled).toEqual([])
    await orderWithAI(page)
    expect((await read()).rows[2]).toMatchObject({ actor: 'sam', receipt: 2, amount: 12000 })
  })
})

async function orderWithAI(page: Page) {
  await button(page, 'New order').click()
  const draft = { service: 'Takeaway', items: [{ productId: 'coffee', quantity: 1 }] }
  await page.route('**/api/assistant/order', route => route.fulfill({ json: draft }), { times: 1 })
  await button(page, 'Order with AI').click()
  await field(page, 'Order instructions').fill('One cappuccino to take away')
  await button(page, 'Review order').click()
  await expect(button(page, 'Charge')).toBeDisabled()
  await button(page, 'Apply to order').click()
  await confirmCash(page)
  await expect(page.getByRole('dialog')).toContainText('TI/2026/000002')
}

async function reviewAgain(page: Page) {
  await button(page, 'Reload POS billing').click()
  await field(page, 'Supplier address').fill(address)
  await choice(page, 'Rule for Cappuccino').selectOption({ index: 1 })
  await button(page, 'Review formats').click()
  await expect(page.locator('.pos-preview')).toContainText('Updated footer')
  await button(page, 'Approve POS billing').click()
  await expect(main(page)).toContainText('Active · v1')
}

test('POS-01/02 · manual review rejects changed branding and a separate prompt prepares a pause', async ({ page }) => {
  await practice(page, async ({ store, read }) => {
    await openWorkspace(page, 'Books')
    await button(page, 'Billing').click()
    await button(page, 'POS billing').click()
    await button(page, 'Configure POS billing').click()
    await configure(page)
    await store.settings.write('receipt', { footer: 'Updated footer', showContact: true })
    await button(page, 'Approve POS billing').click()
    await reviewAgain(page)
    await askOwner(page, 'Pause automatic billing')
    await button(page, 'Review pause').click()
    await expect(main(page)).toContainText('same-day billing')
    await button(page, 'Confirm pause').click()
    await expect(main(page)).toContainText('Automatic POS billing paused')
    await askOwner(page, 'Show POS billing status')
    await expect(main(page)).toContainText('Paused')
    await button(page, 'Point of sale').click()
    await button(page, 'Add Cappuccino').click()
    await confirmCash(page)
    await expect(page.getByRole('dialog')).toContainText('Demo receipt')
    expect((await read()).unbilled).toHaveLength(1)
  })
})

async function blocked(page: Page, item: string, message: string) {
  await button(page, 'Add ' + item).click()
  await button(page, 'Charge').click()
  await expect(page.getByRole('dialog', { name: 'Check POS billing' })).toContainText(message)
  await expect(button(page, 'Confirm cash')).toHaveCount(0)
  await button(page, 'Review order').click()
  await expect(button(page, 'Remove Cappuccino')).toBeVisible()
  await button(page, 'Remove ' + item).click()
}

test('POS-04 · stop mixed and unapproved orders before taking cash and preserve the basket', async ({ page }) => {
  await practice(page, async ({ store, read }) => {
    await askOwner(page, 'Configure POS billing')
    await configure(page)
    await button(page, 'Approve POS billing').click()
    await expect(main(page)).toContainText('Active · v1')
    await button(page, 'Point of sale').click()
    await button(page, 'Add Cappuccino').click()
    await stockLatte(store)
    await store.recipes.save({
      operationId: randomUUID(), productId: 'sandwich', menuRevision: (await store.menu.read()).revision, revision: 0,
      change: { action: 'create', ingredients: [{ name: 'Butter', grams: 10 }], yieldUnits: 1 },
    })
    await store.materials.receive({ operationId: randomUUID(), kind: 'ingredient', name: 'Butter', quantity: 10 }, 'chef')
    await approveRecipe(store, 'sandwich')
    await blocked(page, 'Iced Latte', 'Split taxable')
    await blocked(page, 'Club Sandwich', 'approve Club Sandwich')
    expect((await store.today()).count).toBe(0)
    expect((await read()).revision).toBe(1)
    await confirmCash(page)
    await expect(page.getByRole('dialog')).toContainText('TI/2026/000001')
  })
})
