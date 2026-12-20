import { expect, test } from 'vitest'
import { owner, pilot, quality, ready, start } from '../../tests/trialFixture'
import { prepareSop, type SopReview, type TrialBook } from './index'

function target({ id: reviewId, revision, snapshot, productionRevision }: SopReview) {
  return { reviewId, revision, snapshot, productionRevision }
}

function sign(input: SopReview) {
  const { id: reviewId, revision, snapshot } = input
  return { action: 'signReview', reviewId, revision, snapshot } as const
}

function publish(t: ReturnType<typeof ready>) {
  const reviewRevision = t.book.reviews.at(-1)?.revision ?? 0
  const productionRevision = t.book.releases.at(-1)?.revision ?? 0
  t.save({ action: 'prepareSop', ...t.input, reviewRevision, productionRevision }, quality)
  t.save(sign(t.book.reviews.at(-1)!), quality)
  const action = { action: 'promoteTrial' as const, ...target(t.book.reviews.at(-1)!) }
  t.save(action, owner)
  return action
}

test('RCP-12 · require three signed matching batches, full load, no coaching and identifiable views', () => {
  const { book, ctx, input } = ready()
  const check = (b: TrialBook) => prepareSop(b, input, ctx.evidence)
  expect(check(book)).toEqual([])
  for (const edit of [
    { specHash: 'changed' }, { stage: 'T05' as const }, { chef: pilot.username }, { decision: undefined },
  ]) {
    const runs = book.runs.map((r, i) => i === 7 ? { ...r, ...edit } : r)
    expect(check({ ...book, runs }).length).toBeGreaterThan(0)
  }
  for (const index of [4, 0]) {
    const supportingIds = [book.runs[index].id, input.supportingIds[1]]
    const blockers = prepareSop(book, { ...input, supportingIds }, ctx.evidence)
    expect(blockers.join(' ')).toContain('T06')
    if (index === 4) expect(blockers.join(' ')).toContain('distinct')
  }
  const photo = ctx.evidence.at(-1)!
  photo.ruler = false
  expect(check(book).join(' ')).toContain('V008 · cut')
  photo.ruler = true
  photo.originalId = ctx.evidence.at(-2)!.originalId
  expect(check(book).join(' ')).toContain('reused')
})

test('RCP-12 · manual notes and existing PDFs require reconciliation, with identical evidence checks', () => {
  const { book, ctx, input } = ready()
  const manual = { ...input, source: 'manual' as const, notes: '' }
  expect(prepareSop(book, manual, ctx.evidence).join(' ')).toContain('reconciliation')
  const pdf = { ...input, source: 'attachment' as const, attachmentId: 'a' }
  expect(prepareSop(book, pdf, ctx.evidence).join(' ')).toContain('PDF')
  ctx.evidence.push({ ...ctx.evidence[0], id: 'a', type: 'application/pdf', runId: undefined })
  expect(prepareSop(book, pdf, ctx.evidence)).toEqual([])
  expect(prepareSop(book, manual, []).join(' ')).toContain('ruler')
})

test('RCP-13 · human roles sign the exact pending snapshot and an edit requires fresh review', () => {
  const { book, save, input } = ready()
  save({ action: 'prepareSop', ...input }, quality)
  const proposed = book.reviews[0]
  expect(() => save(sign(proposed))).toThrow(/Executive/)
  expect(() => save({ ...sign(proposed), snapshot: 'other' }, quality)).toThrow(/evidence/)
  save(sign(proposed), quality)
  const signed = book.reviews[0]
  const promote = { action: 'promoteTrial' as const, ...target(signed) }
  expect(() => save(promote, quality)).toThrow(/Owner/)
  save({ action: 'prepareSop', ...input, notes: 'Reviewed PDF', reviewRevision: signed.revision }, quality)
  expect(() => save(promote, owner)).toThrow(/latest/)
  expect(() => save({ ...promote, ...target(book.reviews[1]) }, owner)).toThrow(/quality/)
  expect(book.releases.length).toBe(0)
})

test('RCP-14/15/19 · V005, V007 and V008 freeze P001, V009 and a defect do not edit it', () => {
  const t = ready()
  const { book, save, input } = t
  const command = publish(t)
  const release = structuredClone(book.releases[0])
  expect(release).toMatchObject({ version: 'P001', review: { selectedId: input.selectedId, supportingIds: input.supportingIds } })
  expect(release.review.signatures.map(s => s.role)).toContain('independent')
  expect(release.review.signatures.map(s => s.role)).toContain('owner')
  expect(() => save(command, owner)).toThrow(/pending/)
  expect(save(start()).version).toBe('V009')
  expect(book.releases).toEqual([release])
  save({ action: 'reportDefect', releaseId: release.id, stepId: 'heat', reason: 'Test oven' })
  expect(book.releases[0]).toEqual({ ...release, defects: [expect.objectContaining({ reason: 'Test oven' })] })
  expect(JSON.parse(JSON.stringify(book)).releases[0].formula).toEqual(release.formula)
})

test('RCP-16 · supersession and owner withdrawal never reactivate a prior release', () => {
  const t = ready()
  publish(t)
  publish(t)
  const [prior, current] = t.book.releases
  expect(current).toMatchObject({ version: 'P002', supersedes: prior.id })
  expect(prior.supersededBy).toBe(current.id)
  const withdraw = { action: 'withdrawSop' as const, releaseId: current.id, reason: 'Review equipment' }
  expect(() => t.save(withdraw, quality)).toThrow(/Owner/)
  expect(() => t.save({ ...withdraw, reason: '' }, owner)).toThrow(/required/)
  t.save(withdraw, owner)
  expect(t.book.releases.filter(r => !r.supersededBy && !r.withdrawal)).toEqual([])
  expect(t.book.releases[1].withdrawal?.operator).toBe(owner.username)
})

test('RCP-14 · verify the signed run and evidence again on approval', () => {
  const t = ready()
  t.save({ action: 'prepareSop', ...t.input }, quality)
  t.save(sign(t.book.reviews[0]), quality)
  t.book.runs[4].formula.steps[0].target = 'Edited'
  expect(() => t.save({ action: 'promoteTrial', ...target(t.book.reviews[0]) }, owner)).toThrow(/evidence changed/)
  expect(t.book.releases).toEqual([])
})
