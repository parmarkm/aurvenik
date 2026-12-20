import { expect, test, type Page } from '@playwright/test'
import { chefWeights, type GuestPair, type ObservationInput } from '../shared/trials'
import { button } from './batch-fixture'
import { askOwner, ownerPractice } from './company-fixture'
import { field } from './employee-fixture'
import { confirm } from './recipe-run-fixture'
import { operator, type Operator } from './releaseFixture'
import { owner, setupStudio, studioFormula } from './studioFixture'
import { choice } from './supply-fixture'

async function tasting(op: Operator, draftId: string, stage: 'T03' | 'T04', branch: 'A' | 'B') {
  const runId = await op.save(owner, {
    action: 'startTrial', draftId, stage, branch, draftRevision: branch === 'B' ? 2 : 1, load: 'Control', change: 'Practice',
    comparisonId: stage === 'T03' ? 'pair-a' : undefined,
  })
  const safety = { time: '10 min', temperature: '3 °C', lots: true, allergens: true, diet: true, separation: true }
  const ratings = Object.fromEntries(Object.keys(chefWeights).map(k => [k, 5]))
  const checks: ObservationInput[] = [
    { section: 'process', result: 'Pass', actual: 'Mixed', stepId: 'mix' },
    { section: 'lots', result: 'Pass', actual: 'All clear', safety },
    { section: 'assessment', designPass: true, ratings, result: 'Pass', actual: 'Good' },
  ]
  for (const [index, observation] of checks.entries()) {
    await op.save(owner, { action: 'recordObservation', runId, revision: index + 1, observation })
  }
  return runId
}

async function prepare(op: Operator) {
  const formula = studioFormula()
  const draft = await op.save(owner, { action: 'saveDraft', formula, reason: 'Practice', expected: 0 })
  const portion = await op.save(owner, {
    action: 'saveDraft', formula: { ...formula, productId: 'C02', sku: 'COOKIE' }, reason: 'Practice', expected: 0,
  })
  await tasting(op, draft, 'T03', 'A')
  const alternative = studioFormula()
  alternative.ingredients[0].material = 'Practice almond flour'
  const changed = await op.save(owner, { action: 'saveDraft', formula: alternative, reason: 'Test flavour B', expected: 1 })
  const runId = await tasting(op, changed, 'T03', 'B')
  const pairs: GuestPair[] = Array.from({ length: 11 }, (_, i) => ({
    guest: 'Guest' + i, eligible: true, vote: i < 7 ? 'B' : 'A', first: i % 2 ? 'B' : 'A',
    familiarity: 4, liking: 5, seasoning: 3, drink: 'Tea', temperature: '3', age: '5 min', comment: '',
  }))
  await op.save(owner, { action: 'evaluatePanel', runId, revision: 4, pairs })
  await tasting(op, portion, 'T04', 'A')
}

async function votes(page: Page) {
  await askOwner(page, 'Explain whether B qualifies for a repeat')
  const choose = button(page, 'Select B for repeat')
  await expect(choose).toBeDisabled()
  await expect(page.getByText('11/12')).toBeVisible()
  await field(page, 'Anonymous guest ID').fill('Guest11')
  await field(page, 'Sample age').fill('5 min')
  await field(page, 'Service temperature').fill('3')
  await field(page, 'Drink').fill('Tea')
  await choice(page, 'Preferred code').selectOption('B')
  await field(page, 'Liking (1–5)').fill('5')
  await field(page, 'Familiarity (1–5)').fill('4')
  await field(page, 'Seasoning (3 balanced)').fill('3')
  await field(page, 'Pair meets eligibility requirements').check()
  await button(page, 'Add pair to review').press('Enter')
  await expect(page.getByText(/B qualifies for a repeat\./)).toBeVisible()
  await choose.click()
  await confirm(page, '12 pairs')
}

async function portions(page: Page) {
  await askOwner(page, 'Compare both C02 sizes')
  for (const [index, grams] of ['65', '92'].entries()) {
    const fill = (name: string, value: string) => field(page, name).nth(index).fill(value)
    await fill('Grams', grams)
    await fill('Served', '20')
    await fill('Leftover (g)', '65')
    await fill('Would reorder', '16')
    await fill('Price per unit (paise)', '2000')
    await fill('Total cost (paise)', '25000')
    await fill('Minutes', '30')
    await fill('Daypart', 'Afternoon')
  }
  await button(page, 'Compare sizes').click()
  await expect(page.getByText('80.00%')).toHaveCount(2)
  await expect(page.getByText('5.00%', { exact: true })).toBeVisible()
  await button(page, 'Review comparison').click()
  await confirm(page, '65 g × 20 vs 92 g × 20')
}

test('RCP-09,10 finish an incomplete paired panel and compare measured portions from local prompts', async ({ page }) => {
  await ownerPractice(page, async store => {
    const { studio, siteId } = await setupStudio(store)
    const op = operator(studio, siteId)
    await prepare(op)
    await votes(page)
    await portions(page)
    const { trials } = await op.read()
    expect(trials.runs.find(row => row.panel)?.panel?.selection).toBe('B')
    expect(trials.runs.find(row => row.sizes)?.sizes).toMatchObject([{ grams: 65, served: 20 }, { grams: 92, served: 20 }])
  })
})
