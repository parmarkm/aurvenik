import { expect, test } from 'vitest'
import { fixture, heat, owner, pass, pilot, quality, safety, start, tested } from '../../tests/trialFixture'
import { applyTrial, passBlockers, prepareSop, tastingBlockers, type ObservationInput, type TrialAction } from './index'

test('RCP-07/17 · pinned targets survive edits, operating load, chef and repeated T-codes', () => {
  const t = fixture()
  const a = t.save(start())
  t.observe(heat)
  t.ctx.drafts[0].formula.ingredients[0].quantity = 100
  const b = t.save({ action: 'forkTrial', stage: 'T06', parentId: a.id, load: 'Full load', branch: 'A', change: 'Load' }, quality)
  const c = t.save(start())
  expect([a.version, b.version, c.version]).toEqual(['V001', 'V002', 'V003'])
  expect(new Set([a.batchId, b.batchId, c.batchId]).size).toBe(3)
  expect(b).toMatchObject({ observations: [], parentId: a.id, specHash: a.specHash, chef: quality.username })
  expect(b.formula.ingredients[0].quantity).toBe(500)
  expect(c.specHash).not.toBe(a.specHash)
  expect(t.book.runs[0].observations[0].actual).toBe('95')
  expect(a.observations).toEqual([])
})

test('RCP-07 · authenticate the assignment, pin revisions, scope retries and require full load', () => {
  const t = fixture()
  const direct = () => applyTrial(t.book, start(), { ...t.ctx, actor: { username: 'test', role: 'cashier' } })
  expect(direct).toThrow(/Bakery/)
  const run = t.save(start())
  expect(() => t.observe(heat, quality)).toThrow(/assigned/)
  expect(() => t.observe(safety)).toThrow(/Executive/)
  expect(() => t.save({ ...start('T06'), load: 'Control' } as TrialAction)).toThrow(/full load/)
  t.observe(heat)
  expect(() => t.observe(heat, pilot, run)).toThrow(/changed/)
  t.ctx.siteId = 'other'
  expect(() => t.observe(heat)).toThrow(/site/)
  expect(t.save(start()).version).toBe('V001')
})

test('RCP-08/11 · an isolation cannot be cleared by recording another temperature', () => {
  const t = fixture()
  t.save(start())
  t.observe({ ...heat, actual: '0', result: 'Fail', correction: 'Isolate affected lots', elapsedSeconds: 0 })
  t.observe(heat)
  const run = t.observe(safety, owner)
  expect(tastingBlockers(run).join(' ')).toContain('Critical failure')
  expect(() => t.observe({ section: 'panel', actual: 'Tie', result: 'Recorded' })).toThrow(/Critical/)
  expect(() => t.close(pass)).toThrow(/Critical/)
  const revise = { ...pass, outcome: 'Revise' as const, next: 'Test setting' }
  expect(() => t.close(revise)).toThrow(/due date/)
  const action = { ...revise, due: '2027-01-01', responsible: 'test' }
  expect(() => t.close(action)).toThrow(/isolation/)
  const finished = t.close({ ...action, disposition: 'Held and destroyed' })
  expect(finished.observations[0]).toMatchObject({ actual: '0', correction: 'Isolate affected lots', operator: pilot.username })
  expect(() => t.observe(heat)).toThrow(/locked/)
  expect(() => t.close(pass)).toThrow(/locked/)
})

test('RCP-08 · worksheets preserve blank, zero, dash, N/A, pinned page and field identity', () => {
  const t = fixture()
  t.ctx.worksheets = () => ['lots', 'gtin'].map((section, i) => ({ section, title: 'Sheet', page: 23 + i,
    grids: [{ columns: ['A'], rows: ['a', 'b', 'c', 'd'].map(field => [{ field }]) }] }))
  t.save(start())
  const fields = { a: '', b: '0', c: '-', d: 'N/A · manual' }
  const worksheet = { instance: '1', page: 23, fields }
  const item: ObservationInput = { section: 'lots', actual: 'Test sheet', result: 'Recorded', worksheet }
  const saved = t.observe(item)
  expect(saved.observations[0].worksheet?.fields).toEqual(fields)
  expect(() => t.observe(item)).toThrow(/reason/)
  const another = t.observe({ ...item, worksheet: { ...worksheet, instance: '2' } })
  expect(another.observations.at(-1)?.worksheet?.instance).toBe('2')
  const attempts: Partial<NonNullable<ObservationInput['worksheet']>>[] = [
    { page: 24 }, { fields: { unknown: '1' } }, { fields: { a: 'N/A' } },
  ]
  for (const invalid of attempts) {
    expect(() => t.observe({ ...item, correction: 'test', worksheet: { ...worksheet, ...invalid } })).toThrow()
  }
  expect(() => t.observe({ ...item, correction: 'test', photos: ['missing'] })).toThrow(/uploaded/)
  expect(() => t.observe({ ...item, correction: 'test', photos: [], stepId: 'other' })).toThrow(/step/)
})

test('T02 must isolate one process change and T07 requires a fresh unaided repeat', () => {
  const t = fixture()
  const parent = t.save(start())
  const change = { ...start('T02'), parentId: parent.id } as TrialAction
  expect(() => t.save(change)).toThrow(/one process change/)
  t.ctx.drafts[0].formula.steps[0].time = '1 min'
  expect(t.save(change).version).toBe('V002')
  t.ctx.drafts[0].formula.steps[0].target = '96 °C'
  expect(() => t.save(change)).toThrow(/one process change/)
  tested(t, 'T07')
  t.observe({ ...heat, result: 'Clarification', correction: 'Need guidance' }, quality)
  t.observe(heat, quality)
  expect(passBlockers(t.book.runs.at(-1)!)).toContainEqual(expect.stringMatching(/unaided/))
  expect(() => t.close({ ...pass, unaided: true }, quality)).toThrow(/unaided/)
})

test('RCP-08 · new lots or critical readings invalidate clearance. T05 retains a failed transport check', () => {
  const t = fixture()
  const first = tested(t, 'T05')
  expect(tastingBlockers(first)).toEqual([])
  const updated = t.observe({ section: 'lots', result: 'Recorded', actual: 'New lot' })
  expect(tastingBlockers(updated).join(' ')).toContain('Renew')
  t.observe(safety, quality)
  const reheated = t.observe(heat)
  expect(tastingBlockers(reheated).join(' ')).toContain('Renew')
  t.observe(safety, quality)
  t.observe({ section: 'transport', result: 'Pass', actual: 'Boxed' })
  t.observe({ section: 'transport', result: 'Fail', actual: 'Leaked', correction: 'Repack' })
  expect(() => t.close(pass)).toThrow(/transport/)
})

test('RCP-08 · an attached failed step cannot become kitchen evidence after a successful retest', () => {
  const t = fixture()
  t.ctx.drafts[0].formula.steps[0].critical = false
  const run = tested(t, 'T01')
  const photo = t.ctx.evidence[0]
  t.observe({ ...heat, result: 'Fail', correction: 'Retry', photos: [photo.id] })
  t.observe(heat)
  expect(() => t.close(pass)).toThrow(/V001 · top/)
  t.ctx.evidence.push({ ...photo, id: 'fresh', originalId: 'fresh-original' })
  const passRun = t.close(pass)
  expect(passRun.observations.at(-2)).toMatchObject({ photos: [photo.id], result: 'Fail' })
  const input = { selectedId: run.id, supportingIds: [], approvedPhotos: [photo.id], notes: '',
    source: 'tested' as const, productionRevision: 0, reviewRevision: 0 }
  expect(prepareSop(t.book, input, t.ctx.evidence).join(' ')).toContain('Choose an approved top')
})
