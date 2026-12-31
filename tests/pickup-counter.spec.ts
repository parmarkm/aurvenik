import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import { rulesFor } from '../shared/posBilling'
import { billingOwner } from './billingFixture'
import { practice, fits } from './billing-ui'
import { button } from './batch-fixture'
import { askOwner } from './company-fixture'
import { configure } from './pickupFixture'
import { switchToBarista } from './employee-fixture'
import { openWorkspace } from './workspace'

type Shop = Parameters<Parameters<typeof practice>[1]>[0]

async function enable({ store, company, cafe }: Shop) {
  const pos = store.posBilling
  const view = await pos.read(billingOwner)
  const config = {
    siteId: cafe.id, supplierAddress: 'Example Lane', fssai: '12345678901234',
    items: [{ productId: 'bread', ruleId: rulesFor(view, cafe.id, 'bread')[0].id }],
  }
  const draft = { id: randomUUID(), companyId: company.id, revision: view.revision, config }
  await pos.save({ ...draft, proof: (await pos.preview(draft, billingOwner)).proof }, billingOwner)
  await configure(store, policy => {
    policy.address = policy.pin = false
    policy.grants.cashier = ['book', 'cancel', 'pickup', 'fulfil']
  })
}

async function fill(page: Page) {
  await page.getByLabel('Buyer name').fill('Fictional Patron')
  await page.getByLabel('Billing state').selectOption('27')
  await page.getByLabel('Pickup date and time (IST)').fill('2026-12-22T16:00')
  await page.getByLabel(/adult buyer/).check()
}

test('OB-02D-01/03/06/08 · type a local request, reserve, complete privately and check handover', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 790 })
  await practice(page, async team => {
    await enable(team)
    await switchToBarista(page, team.barista)
    await askOwner(page, 'Start a pickup booking for two loaves.')
    await expect(page.getByLabel('Quantity 1')).toHaveValue('2')
    await fill(page)
    await askOwner(page, 'Review this pickup booking.')
    await expect(page.getByLabel('Pickup review')).toContainText('Estimate')
    await fits(page)
    await button(page, 'Confirm booking').press('Enter')
    await expect(page.getByText('Pre-order B2 · open')).toBeVisible()
    await askOwner(page, 'Can I hand over pre-order 2?')
    await expect(page.getByText(/Do not hand over/)).toBeVisible()
    await askOwner(page, 'Fulfil pre-order 2.')
    await page.getByLabel('Billing address').fill('Test Road')
    await page.getByLabel('Postal PIN').fill('411001')
    await page.getByLabel(/adult buyer/).check()
    await button(page, 'Review final billing').click()
    await expect(page.getByLabel('Pickup review')).toContainText('Cash due')
    await button(page, 'Confirm final billing').click()
    await expect(page.getByText('Pre-order B2 · fulfilled')).toBeVisible()
    await page.getByLabel('Booking reference').fill('B2')
    await button(page, 'Check pickup').click()
    await expect(page.getByText(/Paid. Verify the collector/)).toBeVisible()
    await fits(page)
  })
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
    await page.route('**/api/pickups', async route => {
      if (route.request().method() !== 'PUT') return route.continue()
      await route.fetch()
      await route.abort()
    }, { times: 1 })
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
    await button(page, 'Ask AI').click()
    await page.getByLabel('AI request').fill('Start a pickup booking')
    await button(page, 'Ask').click()
    await expect(page.getByText(/No permission for this pre-order action/)).toBeVisible()
  })
})
