import { randomUUID } from 'node:crypto'
import { expect, type Page } from '@playwright/test'
import { rulesFor } from '../shared/posBilling'
import { billingOwner } from './billingFixture'
import { practice, fits } from './billing-ui'
import { button } from './batch-fixture'
import { askOwner } from './company-fixture'
import { configure } from './pickupFixture'
import { switchToBarista } from './employee-fixture'

export type Shop = Parameters<Parameters<typeof practice>[1]>[0]

export async function enable({ store, company, cafe }: Shop) {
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

export async function fill(page: Page) {
  await page.getByLabel('Buyer name').fill('Fictional Patron')
  await page.getByLabel('Billing state').selectOption('27')
  await page.getByLabel('Pickup date and time (IST)').fill('2026-12-22T16:00')
  await page.getByLabel(/adult buyer/).check()
}

export async function reserveAndIssue(page: Page, team: Shop) {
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
  await expect(button(page, 'Confirm handover')).toHaveCount(0)
  await askOwner(page, 'Fulfil pre-order 2.')
  await page.getByLabel('Billing address').fill('Test Road')
  await page.getByLabel('Postal PIN').fill('411001')
  await page.getByLabel(/adult buyer/).check()
  await button(page, 'Review final billing').click()
  await expect(page.getByLabel('Pickup review')).toContainText('Cash due')
  await button(page, 'Confirm final billing').click()
  await expect(page.getByText('Pre-order B2 · fulfilled')).toBeVisible()
}
