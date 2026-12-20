import { expect, test } from 'vitest'
import { fixture, pass, quality, ratings, start, tested } from '../../tests/trialFixture'
import { chefScore, comparePortions, evaluatePanel, trialCost, type GuestPair, type PortionSize } from './index'

function panel(bVotes: number) {
  return Array.from({ length: 12 }, (_, i): GuestPair => ({
    guest: 'pair-' + i, first: i % 2 ? 'A' : 'B', vote: i < bVotes ? 'B' : i === 11 ? 'tie' : 'A',
    liking: 4, familiarity: 4, seasoning: i < 6 ? 2 : 4, eligible: true, drink: 'Test drink',
    age: '5 min', temperature: '20 °C', comment: 'Unaided',
  }))
}

test('RCP-09 · independent random blind codes, valid pairs including ties and balanced service', () => {
  const t = fixture()
  const a = tested(t, 'T03')
  const b = tested(t, 'T03', 'B')
  expect(a.codes).toEqual({ A: '100', B: '101' })
  expect(b.codes).toEqual(a.codes)
  expect(() => t.save(start('T03', 'B'))).toThrow(/already has/)
  const evaluate = (pairs: GuestPair[]) => evaluatePanel(pairs, a, b)
  const pairs = panel(8)
  expect(evaluate(pairs)).toMatchObject({ qualifies: true, valid: 12, votes: { A: 3, B: 8, tie: 1 }, seasoning: 3 })
  expect(evaluate(panel(7)).qualifies).toBe(false)
  expect(evaluate(pairs.slice(1))).toMatchObject({ qualifies: false, valid: 11 })
  expect(evaluate([pairs[1], ...pairs.slice(1)]).valid).toBe(11)
  expect(evaluate(pairs.map(p => ({ ...p, first: 'A' }))).qualifies).toBe(false)
  for (const key of ['liking', 'familiarity', 'seasoning']) {
    expect(evaluate(pairs.map(p => ({ ...p, [key]: 1 }))).qualifies).toBe(false)
  }
})

test('RCP-09 · chef weighting, incomplete answers, design, scoring and safety are independent', () => {
  expect(chefScore({ taste: 4 })).toMatchObject({ total: null, points: { taste: 16, texture: null } })
  expect(chefScore({ ...ratings, taste: 1 }).total).toBe(84)
  expect(chefScore({ ...ratings, taste: 2, aftertaste: 2 }).total).toBe(85)
  const t = fixture()
  const a = tested(t, 'T03')
  const b = tested(t, 'T03', 'B')
  const pairs = panel(8)
  for (const patch of [{ ratings: {} }, { ratings: { ...ratings, taste: 1 } }, { designPass: false }]) {
    const observations = b.observations.map(o => o.ratings ? { ...o, ...patch } : o)
    expect(evaluatePanel(pairs, a, { ...b, observations }).qualifies).toBe(false)
  }
  expect(evaluatePanel(pairs, { ...a, observations: [] }, b).qualifies).toBe(false)
  expect(evaluatePanel(pairs, a, { ...b, sku: 'other' }).qualifies).toBe(false)
  expect(evaluatePanel(pairs, a, { ...b, formula: a.formula }).qualifies).toBe(false)
})

test('RCP-09 · recording eight votes does not select B or sign the batch', () => {
  const t = fixture()
  tested(t, 'T03')
  const run = tested(t, 'T03', 'B')
  const input = { action: 'evaluatePanel' as const, runId: run.id, revision: run.revision, pairs: panel(8) }
  expect(() => t.save(input)).toThrow(/Executive/)
  expect(() => t.save({ ...input, pairs: panel(7), selection: 'B' }, quality)).toThrow(/eight/)
  const saved = t.save(input, quality)
  expect(saved.panel?.selection).toBeUndefined()
  expect(() => t.close(pass)).toThrow(/choose B/)
  t.save({ ...input, revision: saved.revision, selection: 'B' }, quality)
  const selected = t.close(pass)
  expect(selected.decision?.outcome).toBe('Pass')
  expect(selected.selectionId).toBeUndefined()
  const repeat = t.save(start('T06', 'B'))
  expect(repeat.selectionId).toBe(selected.id)
  expect(repeat.specHash).toBe(selected.specHash)
  expect(t.book.releases).toEqual([])
})

function size(grams: number): PortionSize {
  return { grams, served: 20, leftoverG: grams, reorders: 16, pricePaise: 15000, costPaise: 200000, minutes: 30,
    daypart: 'Test' }
}

test('RCP-10 · portion contribution uses equal daypart and price and twenty portions each', () => {
  const sizes = [size(65), size(92)]
  const c = comparePortions('C02', sizes)
  expect(c.blockers).toEqual([])
  expect(c.results[0]).toEqual({ leftoverPct: 5, reorderPct: 80, hourPaise: 200000 })
  expect(comparePortions('L01', [size(205), size(190)]).blockers).toEqual([])
  expect(comparePortions('L01', sizes).blockers.length).toBeGreaterThan(0)
  expect(comparePortions('F01', sizes)).toMatchObject({ applicable: false, blockers: [expect.stringMatching(/N\/A/)] })
  for (const change of [{ served: 19 }, { pricePaise: 1 }, { daypart: 'Later' }, { leftoverG: 99999 }]) {
    expect(comparePortions('C02', [sizes[0], { ...sizes[1], ...change }]).blockers.length).toBeGreaterThan(0)
  }
  const t = fixture()
  expect(() => t.save(start('T04'))).toThrow(/C02/)
  t.ctx.drafts[0].formula.productId = 'C02'
  const run = tested(t, 'T04')
  expect(() => t.close(pass)).toThrow(/portions/)
  t.save({ action: 'comparePortions', sizes, revision: run.revision, runId: run.id }, quality)
  expect(t.close(pass).sizes).toEqual(sizes)
})

test('Practice costs · waste remains part of usage, no unit cost for a total loss or missing rate', () => {
  const lot = { material: 'Test grain', lot: 'Q', unit: 'mg', issued: 1500, returned: 500, waste: 500, per: 3000 }
  const input = { lots: [lot], good: 2, rejected: 1, packagingPaise: 100, powerPaise: 0, labourPaise: 0, basis: 'Meter' }
  expect(trialCost(input)).toMatchObject({ usage: [1000], totalPaise: null, unitPaise: null })
  const priced = { ...input, lots: [{ ...lot, ratePaise: 302 }] }
  expect(trialCost(priced)).toMatchObject({ totalPaise: 201, unitPaise: 100 })
  expect(trialCost({ ...priced, good: 0 })).toMatchObject({ totalPaise: 201, unitPaise: null })
  expect(() => trialCost({ ...priced, lots: [{ ...lot, returned: 1500 }] })).toThrow(/waste/)
})
