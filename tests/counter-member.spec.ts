import { expect, test } from '@playwright/test'
import { practiceMembers } from '../server/practiceMembers'
import { button } from './batch-fixture'
import { practice } from './billing-ui'
import { switchToBarista } from './employee-fixture'
import { ask } from './practice-day/setup'

import {
  add, card, confirm, delayReply, endpoint, find, member, modal, noTrace, observe, openCart, prompt, view,
} from './member-ui'

test('OB-03B-01/03/04 · keyboard scan → local prompt, explicit comparison, private result and ordinary receipt', async ({ page }) => {
  await practice(page, async ({ store }) => {
    const calls = observe(page)
    await expect(member(page)).toBeEnabled()
    await expect(button(page, 'Non-member')).toHaveAttribute('aria-pressed', 'true')
    await add(page)
    await page.screenshot({ path: test.info().outputPath('basket.png') })
    await member(page).press('Enter')
    await find(page, 'Scan QR')
    const before = await view(page)
    await page.keyboard.press('Escape')
    await ask(page, prompt)
    await find(page, 'Member ID', 'nuarka7k92p')
    expect(await view(page)).toBe(before)
    await confirm(page)
    await noTrace(page)
    expect(calls.join(' ')).not.toMatch(/NUARK-A7K92P|nuarka7k92p|\/api\/customers|\/api\/assistant\/order|\/claim/)
    expect((await store.today()).count).toBe(0)
    await expect(button(page, 'Charge')).toBeDisabled()
    await button(page, 'Non-member').click()
    await button(page, 'Charge').click()
    await button(page, 'Confirm cash').click()
    await expect(modal(page)).toContainText('Payment complete')
    await expect(modal(page)).not.toContainText('NUARK-')
    expect(await store.today()).toMatchObject({ count: 1, total: 12000 })
  }, true, false, undefined, practiceMembers)
})

test('OB-03B-01/04 · Barista prompt → verified phone → barcode on mobile, end check and edit basket', async ({ page }) => {
  await practice(page, async ({ barista }) => {
    await switchToBarista(page, barista)
    await add(page)
    await page.setViewportSize({ width: 375, height: 740 })
    await ask(page, 'Verify membership for this order.')
    await find(page, 'Mobile', '+1 202 555 0103')
    const before = await view(page)
    await page.screenshot({ path: test.info().outputPath('mobile-match.png') })
    await page.keyboard.press('Escape')
    await openCart(page)
    await find(page, 'Barcode')
    expect(await view(page)).toBe(before)
    await confirm(page)
    await button(page, 'Member verified').click()
    await button(page, 'End check').click()
    await member(page).click()
    await find(page, 'Member ID', 'NUARK-P4M8CX')
    await expect(modal(page)).toContainText('Primary member')
    await confirm(page)
    await button(page, 'Increase Cappuccino').click()
    await expect(member(page)).toBeEnabled()
    await expect(button(page, 'Charge')).toBeDisabled()
    await button(page, 'Non-member').click()
    await expect(button(page, 'Charge')).toBeEnabled()
    await noTrace(page)
  }, true, false, undefined, practiceMembers)
})

test('OB-03B-02/04 · unconfirmed card and a cancelled late response never replace the basket', async ({ page }) => {
  await practice(page, async ({ store }) => {
    await add(page)
    await member(page).click()
    await expect(modal(page)).toContainText('Practice · Sample cards only')
    await find(page, 'Member ID', 'NUARK-T6J3BZ')
    await expect(modal(page).getByRole('alert')).toContainText('Could not confirm')
    await button(page, 'Continue without membership').click()
    const deliver = await delayReply(page)
    await member(page).click()
    await find(page, 'Barcode')
    await button(page, 'Cancel check').click()
    const late = page.waitForResponse(endpoint)
    deliver()
    await late
    await expect(modal(page)).toHaveCount(0)
    await expect(button(page, 'Charge')).toBeEnabled()
    expect((await store.today()).count).toBe(0)
  }, true, false, undefined, practiceMembers)
})

test('OB-03B-02/03 · no reader or consent, pasted private prompts stay local, walk-in still available', async ({ page }) => {
  await practice(page, async () => {
    const calls: string[] = []
    page.on('request', req => calls.push(req.url() + req.postData()))
    await add(page)
    await button(page, 'Ask AI').click()
    const editor = page.getByLabel('AI request')
    await editor.fill('Find member ' + card)
    await button(page, 'Ask').click()
    expect(await editor.evaluate(el => (el as HTMLTextAreaElement).validationMessage)).toContain('private')
    await editor.fill(prompt)
    await button(page, 'Ask').click()
    await button(page, 'Continue without membership').click()
    await member(page).click()
    await expect(modal(page).getByRole('alert')).toContainText('unavailable')
    await expect(modal(page).getByRole('checkbox')).toHaveCount(0)
    await expect(modal(page).getByRole('textbox')).toHaveCount(0)
    expect(calls.join(' ')).not.toMatch(/NUARK-A7K92P|\/api\/checkout\/member(?!-setup)/)
    await button(page, 'Continue without membership').click()
    await expect(button(page, 'Charge')).toBeEnabled()
  })
})

test('OB-03B-03/04 · retry a lost verification response and clear the result across an account switch', async ({ page }) => {
  await practice(page, async ({ barista, store }) => {
    await add(page)
    await member(page).click()
    await find(page, 'Member ID')
    await view(page)
    let ref = ''
    await page.route(endpoint, async route => {
      const response = await route.fetch()
      ref = (await response.json()).reviewRef
      await route.abort()
    }, { times: 1 })
    await button(page, 'Verify member').click()
    await expect(modal(page).getByRole('alert')).toContainText('Could not check')
    const retry = page.waitForResponse(endpoint)
    await confirm(page)
    expect((await (await retry).json()).reviewRef).toBe(ref)
    await expect(button(page, 'Member verified')).toBeVisible()
    await switchToBarista(page, barista)
    await expect(button(page, 'Member verified')).toHaveCount(0)
    await noTrace(page)
    expect((await store.today()).count).toBe(0)
  }, true, false, undefined, practiceMembers)
})

test('OB-03B-04 · closing while End check is in flight never leaves a stale verified badge', async ({ page }) => {
  await practice(page, async () => {
    await add(page)
    await member(page).click()
    await find(page, 'Member ID')
    await confirm(page)
    await button(page, 'Member verified').click()
    const deliver = await delayReply(page)
    await button(page, 'End check').click()
    await button(page, 'Back to basket').click()
    const late = page.waitForResponse(endpoint)
    deliver()
    await late
    await expect(member(page)).toBeEnabled()
    await member(page).click()
    await find(page, 'Member ID', 'NUARK-P4M8CX')
    await expect(modal(page)).toContainText('Primary member')
  }, true, false, undefined, practiceMembers)
})
