import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import { button } from './batch-fixture'
import { askOwner } from './company-fixture'
import { field, type Team } from './employee-fixture'
import { confirm } from './recipe-run-fixture'
import { studioFormula, studioInput } from './studioFixture'
import { actor, book, choice, code, dialog, review, supplier, supplyPractice } from './supply-fixture'
import { openWorkspace } from './workspace'

async function stock({ store, mapping }: Team) {
  const siteId = mapping.bakeryId
  const receiptId = randomUUID()
  await store.supply.save({
    operationId: receiptId, siteId, revision: 0,
    change: { action: 'delivery', supplier, code, reference: 'DN-3', date: '2026-01-01', lot: 'L3', accepted: 2000, damaged: 0 },
  }, actor)
  const issue = await store.supply.save({
    operationId: randomUUID(), siteId, revision: 1,
    change: { action: 'issue', receiptId, trial: 'Legacy', quantity: 200, reason: 'Weighed' },
  }, actor)
  const formula = studioFormula()
  formula.ingredients[0].code = code
  const { id: draftId } = await store.studio.save(studioInput(siteId, 0, {
    action: 'saveDraft', expected: 0, formula, reason: 'Practice recipe',
  }), actor)
  const { id: runId } = await store.studio.save(studioInput(siteId, 1, {
    action: 'startTrial', draftId, draftRevision: 1, stage: 'T01', branch: 'A', load: 'Control', change: '',
  }), actor)
  return { runId, issue, receiptId }
}

const ledger = (page: Page) => button(page, 'Issue or reconcile materials').click()

async function issue(page: Page, receiptId: string) {
  await openWorkspace(page, 'Recipes')
  await button(page, 'Trials').click()
  await button(page, 'Open V001').click()
  await ledger(page)
  await button(page, 'Issue for trial').click()
  await choice(page, 'Available lot').selectOption(receiptId)
  await expect(field(page, 'Trial reference')).toHaveAttribute('readonly', '')
  await field(page, 'Issue quantity').fill('500 mg')
  await field(page, 'Reason').fill('Control mix')
  await review(page)
  await button(page, 'Confirm changes').click()
  await expect(dialog(page)).toHaveCount(0)
}

async function match(page: Page, id: string) {
  await askOwner(page, 'Match a prior trial issue')
  await ledger(page)
  await dialog(page).getByText('Match a prior trial issue', { exact: true }).click()
  await choice(page, 'Unlinked issue').selectOption(id)
  await field(page, 'Reason for match').fill('Checked signed slip')
  await button(page, 'Review match').click()
  await confirm(page, 'Checked signed slip')
}

async function reconcile(page: Page, id: string) {
  await ledger(page)
  await button(page, 'Reconcile trial').click()
  await choice(page, 'Open issue').selectOption(id)
  await field(page, 'Returned quantity').fill('50 mg')
  await field(page, 'Discarded quantity').fill('25 mg')
  await field(page, 'Reason').fill('Safe return')
  await field(page, 'Safe to return').check()
  await review(page)
  await button(page, 'Confirm changes').click()
  await expect(dialog(page)).toHaveCount(0)
  await ledger(page)
  await expect(dialog(page)).toContainText('Used 150 mg incl. 25 mg discarded')
}

test('P05-A binds new issues, separately reviews historical matches and preserves accepted returns', async ({ page }) => {
  await supplyPractice(page, async team => {
    const initial = await stock(team)
    await issue(page, initial.receiptId)
    const { entries, lots } = await book(team)
    expect(entries[2].change).toMatchObject({ runId: initial.runId, quantity: 500 })
    expect(lots[0].available).toBe(1300)
    await match(page, initial.issue.operationId)
    expect((await book(team)).lots).toEqual(lots)
    await reconcile(page, initial.issue.operationId)
    expect((await book(team)).lots[0].available).toBe(1350)
  })
})
