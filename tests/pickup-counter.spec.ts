import { expect, test, type Page } from '@playwright/test'
import { practice, fits } from './billing-ui'
import { button } from './batch-fixture'
import { askOwner } from './company-fixture'
import { configure } from './pickupFixture'
import { switchToBarista } from './employee-fixture'
import { openWorkspace } from './workspace'
import { enable, fill, reserveAndIssue, type Shop } from './pickup-counter-fixture'

function handover(title: string, width: number, run: (page: Page, team: Shop) => Promise<void>) {
  test('OB-02E-E4 · ' + title, async ({ page }) => {
    await page.setViewportSize({ width, height: 790 })
    await practice(page, async team => {
      await reserveAndIssue(page, team)
      await run(page, team)
    })
  })
}

const record = 'Record handover for pre-order B2'

async function denied(page: Page, prompt: string) {
  await button(page, 'Ask AI').click()
  await page.getByLabel('AI request').fill(prompt)
  await button(page, 'Ask').click()
  await expect(page.getByText(/No permission for this pre-order action/)).toBeVisible()
}

function loseReply(page: Page, path: string) {
  return page.route('**/api/' + path, async route => {
    if (route.request().method() !== 'PUT') return route.continue()
    await route.fetch()
    await route.abort()
  }, { times: 1 })
}

async function checkReview(page: Page) {
  const panel = page.getByLabel('Handover review')
  await expect(page.getByText(/Paid. Verify the collector/)).toBeVisible()
  await expect(panel).toContainText('Receipt #0001')
  await expect(panel).toContainText('2 × Sourdough Loaf')
  await expect(panel).not.toContainText('Fictional Patron')
  await expect(button(page, 'Confirm handover')).toBeEnabled()
  await fits(page)
}

handover('OB-02D-01/03/06/08 · reserve and issue, then confirm with a keyboard on mobile', 375, async (page) => {
  await page.getByLabel('Booking reference').fill('B2')
  await button(page, 'Check pickup').press('Enter')
  await checkReview(page)
  await button(page, 'Dismiss').press('Enter')
  await expect(button(page, 'Confirm handover')).toHaveCount(0)
  await askOwner(page, record)
  await checkReview(page)
  await button(page, 'Confirm handover').press('Enter')
  await expect(page.getByText(/Handed over on .* IST/)).toBeVisible()
  await expect(button(page, 'Confirm handover')).toHaveCount(0)
  await fits(page)
})

handover('changed reference clears review, recover a lost handover response on tablet', 768, async (page) => {
  await askOwner(page, 'Can I hand over pre-order 2?')
  await checkReview(page)
  await page.getByLabel('Booking reference').fill('B9')
  await expect(button(page, 'Confirm handover')).toHaveCount(0)
  await askOwner(page, record)
  await expect(page.getByLabel('Booking reference')).toHaveValue('B2')
  await checkReview(page)
  await loseReply(page, 'pickups/handover')
  await button(page, 'Confirm handover').press('Enter')
  await expect(page.getByText(/Handover uncertain. Check pickup for B2/)).toBeVisible()
  await expect(button(page, 'Confirm handover')).toHaveCount(0)
  await page.reload()
  await askOwner(page, 'Can I hand over pre-order 2?')
  await expect(page.getByText(/Handed over on .* IST/)).toBeVisible()
  await expect(button(page, 'Confirm handover')).toHaveCount(0)
  await fits(page)
})

handover('desktop review cannot survive revocation', 1366, async (page, team) => {
  await askOwner(page, record)
  await checkReview(page)
  await configure(team.store, p => { p.grants.cashier = ['fulfil'] })
  const response = page.waitForResponse(r => r.url().endsWith('/api/pickups/handover'))
  await button(page, 'Confirm handover').press('Enter')
  expect((await response).status()).toBe(403)
  await expect(button(page, 'Check pickup')).toHaveCount(0)
  await expect(button(page, 'Confirm handover')).toHaveCount(0)
  await denied(page, record)
})

test('OB-02D-02/05/07 · lost response, recovery, cancellation and revoked prompt', async ({ page }) => {
  await practice(page, async team => {
    await enable(team)
    await switchToBarista(page, team.barista)
    await openWorkspace(page, 'Sales')
    await button(page, 'Book pickup').click()
    await page.getByLabel('Item 1').selectOption('bread')
    await fill(page)
    await button(page, 'Review booking').click()
    await loseReply(page, 'pickups')
    await button(page, 'Confirm booking').click()
    await expect(page.getByText(/Connection interrupted/)).toBeVisible()
    await page.reload()
    await askOwner(page, 'Did my last pickup booking save?')
    await expect(page.getByText('Pre-order B2 · open')).toBeVisible()
    expect(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))).not.toContain('Fictional Patron')
    await askOwner(page, 'Cancel pre-order 2.')
    await page.getByLabel('Cancellation reason').fill('Test cancellation')
    await button(page, 'Review cancellation').click()
    await button(page, 'Confirm cancellation').click()
    await expect(page.getByText('Pre-order B2 · cancelled')).toBeVisible()
    await configure(team.store, p => { p.grants.cashier = [] })
    await denied(page, 'Start a pickup booking')
  })
})
