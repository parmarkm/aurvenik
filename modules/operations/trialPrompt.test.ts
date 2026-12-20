import { expect, test } from 'vitest'
import { checkRoute } from '../../server/assistant/promptAccess'
import { localOnly, localOperation } from '../../shared/operations'
import { trialPrompt, type TrialIntent } from '../../shared/trialPrompt'
import { destination } from '../../web/studio/navigation'

const sku = 'NAF01V5'
const full = 'Compare the full R04 package with my sample.'

test.each<[string, TrialIntent]>([
  ['Check my R04 file for missing data.', { action: 'previewReference' }],
  [full, { action: 'previewReference', reconcile: true }],
  ['Prepare the four F01 variants for import.', { action: 'commitReference', productId: 'F01' }],
  ['Please open the F01 cream instructions.', { action: 'getReference', productId: 'F01', section: 'cream' }],
  ['Start an eggless draft.', { action: 'saveDraft', diet: 'eggless' }],
  ['Start an eggless 500 g Test Bake draft.', { action: 'saveDraft', diet: 'eggless', grams: 500, name: 'Test Bake' }],
  ['Show the raw materials for naf01v5.', { action: 'previewPick', sku }],
  ['Show raw requirements for test-01_5.', { action: 'previewPick', sku: 'TEST-01_5' }],
  ['Prepare the l01 oven steps for review.', { action: 'saveProgramme', productId: 'L01' }],
  ['Add a reference picture to the cream step.', { action: 'attachEvidence', section: 'cream' }],
  ['Prepare T01 for NAF01V5.', { action: 'startTrial', stage: 'T01', sku }],
  ['Prepare T07 for TEST01.', { action: 'startTrial', stage: 'T07', sku: 'TEST01' }],
  ['Match a prior trial issue', { action: 'linkTrialIssue' }],
  ['Open trial materials for v005.', { action: 'linkTrialIssue', version: 'V005', materials: true }],
  ['Open the two-minute cream check.', { action: 'recordObservation', section: 'cream' }],
  ['Open safety clearance for this trial', { action: 'recordObservation', section: 'lots', clearance: true }],
  ['Open trial costs', { action: 'recordObservation', section: 'costs' }],
  ['Open trial worksheets', { action: 'recordObservation', section: 'forms' }],
  ['Record the failed cream check and prepare a revision.', { action: 'recordDecision', section: 'cream' }],
  ['Repeat V005 for a full load.', { action: 'forkTrial', version: 'V005', stage: 'T06' }],
  ['Show why B qualified for a repeat.', { action: 'evaluatePanel' }],
  ['Review paired votes for A and B', { action: 'evaluatePanel', entry: true }],
  ['Compare the two C02 sizes.', { action: 'comparePortions', productId: 'C02' }],
  ['Review L01 portion comparison', { action: 'comparePortions', productId: 'L01', entry: true }],
  ['What is missing for kitchen approval?', { action: 'prepareSop' }],
  ['Open the quality review for this version.', { action: 'signReview' }],
  ['Prepare version V005 for production approval.', { action: 'promoteTrial', version: 'V005' }],
  ['Show the current kitchen SOP for NAF01V5.', { action: 'renderSop', sku }],
  ['Open withdrawal review for this SOP.', { action: 'withdrawSop' }],
  ['Which trial produced p001?', { action: 'getProductionHistory', release: 'P001' }],
  ['Report a defect in P001.', { action: 'reportDefect', release: 'P001' }],
])('P05-A the Recipes editor receives only the proposed selection for %s', (text, expected) => {
  expect(trialPrompt(text)).toStrictEqual(expected)
  expect(trialPrompt(text)).toStrictEqual(expected)
  expect(localOperation(text)).toMatchObject({ id: 'trials.' + expected.action, task: 'recipe' })
  expect(localOnly(text)).toBe(true)
})

test('P05-A each action opens the matching manual view inside Recipes', () => {
  const pages: Record<string, TrialIntent['action'][]> = {
    library: ['saveDraft', 'previewPick', 'saveProgramme', 'attachEvidence', 'getReference'],
    import: ['previewReference', 'commitReference'],
    trials: ['startTrial', 'recordObservation', 'recordDecision', 'evaluatePanel', 'comparePortions',
      'prepareSop', 'signReview', 'promoteTrial', 'forkTrial', 'linkTrialIssue'],
    production: ['renderSop', 'withdrawSop', 'getProductionHistory', 'reportDefect'],
  }
  for (const [page, actions] of Object.entries(pages)) {
    for (const action of actions) expect(destination({ action }), action).toBe(page)
  }
})

test.each([
  'Open F01 cream instructions and send to API', 'Upload R04 from /tmp/private.json',
  'Prepare F01 for import and confirm', 'Start an eggless 0 g draft', 'Prepare T09 for NAF01V5',
  'Prepare T02 control for NAF01V5', 'Add a picture to this step from local.jpg',
  'Record a failed check and approve', 'Explain whether B qualifies with 7 votes',
  'Compare both C02 sizes; approve', 'Open the timed cream check\nrecord 50', 'Repeat V005 for two loads',
  'Sign quality review for this version', 'Prepare V005 for production approval with password secret',
  'Approve SOP now', 'Show kitchen S\u200bOP', 'Open ＳＯＰ', 'Show raw requirements for',
  'Report a defect in P001 and withdraw', 'Enable recipe trials for employee E01 and save',
  'Show raw requirements for 0123456789012', 'Prepare T01 for 0123456789012',
  'Show plan P000001 and show SOP', 'Show plan P001', 'Show P000001',
])('P05-A reject unsupported, private or compound instructions on every proposal path: %s', text => {
  expect(trialPrompt(text)).toBeUndefined()
  expect(localOperation(text)).toBeUndefined()
  expect(localOnly(text)).toBe(true)
  for (const path of ['', '/recipe', '/order', '/hold', '/menu', '/batch']) {
    expect(checkRoute(path, text, 'admin')).toEqual({ invalid: true })
  }
})

test('P05-A stock, accounting and legacy recipes retain their existing operations', () => {
  expect(localOnly('Show plan P000001')).toBe(false)
  expect(localOperation('Issue materials for trial')?.id).toBe('supply.issue')
  expect(localOperation('Reconcile trial RUN-1 at BAK')?.id).toBe('supply.reconcile')
  expect(localOperation('Show the opening trial balance')?.id).toBe('books.trial')
  expect(localOperation('Show recipe for Pineapple Cake')?.id).toBe('browse.recipe')
  expect(localOperation('Set recipe yield for Sourdough Loaf to 10 units')?.id).toBe('yield')
})
