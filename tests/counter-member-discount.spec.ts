import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import { practiceEntitlements, practiceMembers } from '../server/practiceMembers'
import type { openStore } from '../server/store'
import { rulesFor } from '../shared/posBilling'
import { button } from './batch-fixture'
import { compare, practice } from './billing-ui'
import { billingClock, billingOwner } from './billingFixture'
import { switchToBarista } from './employee-fixture'
import { add, card, confirm, find, member, modal, noTrace, observe, view } from './member-ui'
import { ask } from './practice-day/setup'

const prompt = 'Show this order’s member discount.'
const path = '**/api/checkout/member-discount'
const review = (page: Page) => button(page, 'Review discount').press('Enter')
const close = (page: Page) => button(page, 'Back to basket').press('Enter')

async function manual(page: Page) {
  await expect(member(page)).toBeEnabled()
  await member(page).press('Enter')
  await find(page, 'Member ID')
  await button(page, 'Verify member').press('Enter')
  await review(page)
}

async function estimate(page: Page) {
  await compare(page, [
    'Member discount', '17.5%', 'Save ₹27.00', '₹180.00', '₹153.00', 'Menu prices · GST unavailable',
    'Lifetime saving', '₹18.00', 'Extra saving', '₹9.00', '₹200.00 available', 'Charge uses this reviewed total',
  ], modal(page))
  const lines = modal(page).getByRole('listitem')
  await expect(lines.filter({ hasText: 'Cappuccino' })).toContainText('Eligible for extra · Save ₹21.00')
  await expect(lines.filter({ hasText: 'Sourdough Loaf' })).toContainText('Lifetime only · Excluded from extra · Save ₹6.00')
  await expect(modal(page)).not.toContainText('NUARK')
  return modal(page).innerText()
}

test('OB-03D-03 · keyboard review and offline prompt agree on the paid ₹153', async ({ page }) => {
  await practice(page, async ({ store }) => {
    const calls = observe(page)
    await add(page)
    await button(page, 'Add Sourdough Loaf').click()
    const first = page.waitForResponse(path)
    await manual(page)
    const text = await estimate(page)
    await page.screenshot({ path: test.info().outputPath('discount-desktop.png') })
    await page.keyboard.press('Escape')
    await ask(page, prompt)
    expect(await estimate(page)).toBe(text)
    const next = page.waitForResponse(path)
    await button(page, 'Refresh discount').click()
    const previousQuote = (await (await first).json()).quoteRef
    expect((await next).request().postDataJSON()).toEqual({ ...(await first).request().postDataJSON(), previousQuote })
    expect((await (await next).json()).quoteRef).toBe((await (await first).json()).quoteRef)
    await close(page)
    await noTrace(page)
    expect(calls.join(' ')).not.toMatch(/NUARK|555.?0103|\/api\/assistant\/order|\/claim/)
    expect((await store.today()).count).toBe(0)
    await button(page, 'Charge').click()
    await expect(modal(page)).toContainText('₹153.00')
    await button(page, 'Confirm cash').click()
    const saved = ['NUARK-•••92P', 'Saved ₹21.00', 'Saved ₹6.00', '₹153.00', 'Member savings', '₹27.00']
    await compare(page, ['Payment complete', ...saved], modal(page))
    await expect(modal(page)).not.toContainText(/Simran|Oat milk|NUARK-A7K92P/)
    await button(page, 'View invoice').click()
    await compare(page, saved, modal(page))
    await expect(modal(page)).not.toContainText(/Simran|Oat milk|NUARK-A7K92P/)
    expect(await store.today()).toMatchObject({ count: 1, total: 15300 })
  }, true, false, undefined, practiceMembers, practiceEntitlements)
})

async function approve(store: Awaited<ReturnType<typeof openStore>>, companyId: string, siteId: string) {
  const pos = store.posBilling
  const view = await pos.read(billingOwner)
  const items = [{ productId: 'coffee', ruleId: rulesFor(view, siteId, 'coffee')[0].id }]
  const config = { items, siteId, supplierAddress: 'Test Street', fssai: '12345678901234' }
  const draft = { id: randomUUID(), revision: view.revision, companyId, config }
  const { proof } = await pos.preview(draft, billingOwner)
  await pos.save({ ...draft, proof }, billingOwner)
}

async function promptBeforeVerification(page: Page) {
  const calls = observe(page)
  await button(page, 'Ask AI').click()
  const editor = page.getByLabel('AI request')
  await editor.fill(prompt + ' ' + card)
  await editor.press('Enter')
  expect(await editor.evaluate(el => (el as HTMLTextAreaElement).validationMessage)).toContain('private')
  await editor.fill(prompt)
  await editor.press('Enter')
  await find(page, 'Scan QR')
  await view(page)
  expect(calls.join(' ')).not.toMatch(/NUARK|member-discount|\/api\/assistant\/order/)
  await confirm(page)
}

test('OB-03C-03/04 · Barista switches inputs on mobile, verifies privately and sees capped GST pricing', async ({ page }) => {
  await practice(page, async ({ store, company, cafe, barista }) => {
    await approve(store, company.id, cafe.id)
    await switchToBarista(page, barista)
    await add(page)
    await page.setViewportSize({ width: 375, height: 740 })
    await promptBeforeVerification(page)
    await ask(page, prompt)
    await compare(page, ['₹103.00', 'CGST', 'SGST', 'Monthly cap limits the extra saving from ₹9.00 to ₹5.00'], modal(page))
    const text = await modal(page).innerText()
    await page.screenshot({ path: test.info().outputPath('discount-mobile.png') })
    await close(page)
    const cart = page.getByRole('button', { name: /View order/ })
    if (await cart.isVisible()) await cart.click()
    await button(page, 'Member verified').click()
    await review(page)
    await expect(modal(page)).toContainText('₹103.00')
    expect(await modal(page).innerText()).toBe(text)
    await close(page)
    await button(page, 'Member verified').click()
    await button(page, 'End check').click()
    await expect(member(page)).toBeEnabled()
    expect((await store.today()).count).toBe(0)
  }, true, false, undefined, practiceMembers, query => ({ ...practiceEntitlements(query)!, remaining: 500 }))
})

async function cancelPending(page: Page) {
  let release!: () => void
  const delayed = new Promise<void>(resolve => { release = resolve })
  await page.route(path, async route => {
    const response = await route.fetch()
    await delayed
    await route.fulfill({ response })
  }, { times: 1 })
  await manual(page)
  await expect(modal(page).getByRole('status')).toContainText('Checking')
  await button(page, 'Cancel review').click()
  const late = page.waitForResponse(path)
  release()
  await late
  await expect(modal(page)).toHaveCount(0)
}

test('OB-03C-02/03 · ignore late reply, recover a lost refresh and remove an expired quote', async ({ page }) => {
  await practice(page, async () => {
    await add(page)
    await cancelPending(page)
    const initial = page.waitForResponse(path)
    await ask(page, prompt)
    await expect(modal(page)).toContainText('₹99.00')
    const previousQuote = (await (await initial).json()).quoteRef
    await page.route(path, async route => {
      await route.fetch()
      await route.abort()
    }, { times: 1 })
    await button(page, 'Refresh discount').click()
    await expect(modal(page).getByRole('alert')).toContainText('Could not check')
    const retry = page.waitForResponse(path)
    await button(page, 'Try again').click()
    expect((await retry).request().postDataJSON().previousQuote).toBe(previousQuote)
    await expect(modal(page)).toContainText('₹99.00')
    await expect(modal(page).getByRole('alert')).toContainText('expired')
    await expect(modal(page)).not.toContainText('₹99.00')
    await close(page)
    await expect(button(page, 'Charge')).toBeDisabled()
    await button(page, 'Increase Cappuccino').click()
    await expect(member(page)).toBeEnabled()
  }, true, false, undefined, practiceMembers, query => ({ ...practiceEntitlements(query)!, expiresAt: +billingClock() + 3000 }))
})
