import { expect, test } from 'vitest'
import { blankStage } from '../formula'
import { fixture, heat, owner, pass, safety, start, tested } from '../../tests/trialFixture'
import { canIssue, passBlockers, programmeTargets, type ObservationInput, type TrialIssueSnapshot } from './index'

test('RCP-08 · unlinked or unrelated weighing cannot cover a second allocation of the same material', () => {
  const t = fixture()
  const { ingredients } = t.ctx.drafts[0].formula
  ingredients.push({ ...ingredients[0], id: 'm2', component: 'Topping' })
  tested(t, 'T01')
  const measurement: ObservationInput = { section: 'weighing', actual: '500 mg', result: 'Pass' }
  t.observe({ ...measurement, measured: { Ingredient: ingredients[1].material, Component: 'Topping' } })
  expect(() => t.close(pass)).toThrow(/Topping/)
  expect(() => t.observe({ ...measurement, ingredientId: 'm3' })).toThrow(/weighing line/)
  expect(() => t.observe({ ...heat, ingredientId: 'm2' })).toThrow(/weighing line/)
  t.observe({ ...measurement, ingredientId: 'm2', actual: 'Pending' })
  expect(() => t.close(pass)).toThrow(/Topping/)
  t.observe({ ...measurement, ingredientId: 'm2' })
  expect(t.close(pass).decision?.outcome).toBe('Pass')
})

test('RCP-03/08 · each enabled heating stage, proof and preheat needs a reading before sign-off', () => {
  const t = fixture()
  const formula = t.ctx.drafts[0].formula
  expect(programmeTargets(formula)).toEqual([])
  formula.programme = {
    ...formula.programme, oven: 'Test oven', preheat: '190', proofer: 'Test proof', proof: 'Rise 30 min',
    stages: ['one', 'two'].map(id => ({ ...blankStage(id), min: 10, max: 15 })),
  }
  const run = tested(t, 'T01')
  const ids = programmeTargets(run.formula).map(t => t.id)
  expect(ids).toEqual(['proof', 'preheat', 'stage:one', 'stage:two'])
  const reading: ObservationInput = { section: 'process', actual: '180 °C', result: 'Pass' }
  expect(() => t.observe({ ...reading, programmeId: 'stage:other' })).toThrow(/programme target/)
  for (const programmeId of ids) {
    expect(() => t.close(pass)).toThrow(/actual reading/)
    t.observe({ ...reading, programmeId })
  }
  t.observe({ ...reading, programmeId: 'stage:two', result: 'Fail', correction: 'Recheck' })
  expect(() => t.close(pass)).toThrow(/Stage 2/)
  t.observe({ ...reading, programmeId: 'stage:two' })
  expect(t.close(pass).decision?.outcome).toBe('Pass')
})

test('RCP-11/12 · missing, duplicated or unrelated views stop a pass before the batch locks', () => {
  const t = fixture()
  const run = tested(t, 'T01')
  const { evidence } = t.ctx
  const cut = evidence.pop()!
  expect(passBlockers(run, evidence).join(' ')).toContain('cut')
  expect(() => t.close(pass)).toThrow(/cut/)
  evidence.push({ ...cut, batchId: 'other' })
  expect(() => t.close(pass)).toThrow(/cut/)
  evidence[2] = { ...cut, originalId: evidence[1].originalId }
  expect(() => t.close(pass)).toThrow(/reused/)
  evidence.push({ ...cut, id: 'new' })
  expect(t.close(pass).decision?.outcome).toBe('Pass')
})

test('RCP-08 · only storage can supply lot history and clearance freezes it against further issues', () => {
  const t = fixture()
  const issue: TrialIssueSnapshot = {
    issueId: 'issued', receiptId: 'received', reconciliationId: 'reconciled', code: 'M1', lot: 'A1',
    issued: 15, returned: 5, discarded: 1, safe: true, unit: 'mg',
    issuedAt: '0', operator: 'test', reconciledAt: '1', reconciledBy: 'test',
  }
  expect(canIssue(t.save(start()))).toBe(true)
  expect(() => t.observe({ ...safety, issues: [issue] } as ObservationInput, owner)).toThrow(/required trial fields/)
  expect(canIssue(t.observe(heat))).toBe(true)
  t.ctx.issues = [issue]
  const checked = t.observe(safety, owner)
  expect(canIssue(checked)).toBe(false)
  issue.lot = 'different'
  expect(checked.observations.at(-1)?.issues?.[0].lot).toBe('A1')
  t.save(start())
  expect(canIssue(t.observe({ ...heat, result: 'Fail', correction: 'Isolated' }))).toBe(false)
})
