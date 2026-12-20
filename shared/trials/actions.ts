import { z } from 'zod'
import { costs, description, id, keys, note, pair, portion, ratings, sections, stages } from './protocol'

const revision = z.int().nonnegative()
const start = {
  stage: z.enum(keys(stages)), branch: z.enum(['A', 'B']), load: id, change: note, comparisonId: id.optional(),
}
const target = { runId: id, revision }
const safety = z.strictObject({
  lots: z.boolean(), diet: z.boolean(), allergens: z.boolean(), separation: z.boolean(),
  time: description, temperature: description,
})

const worksheet = z.strictObject({
  instance: id, page: z.int().positive(), fields: z.record(id, note),
})
const observation = z.strictObject({
  section: z.enum(keys(sections)), stepId: id.optional(), actual: description, unit: id.optional(),
  ingredientId: id.optional(), programmeId: z.string().trim().min(1).max(200).optional(),
  elapsedSeconds: z.int().nonnegative().optional(), measured: z.record(id, note).optional(),
  result: z.enum(['Recorded', 'Pass', 'Fail', 'Critical failure', 'N/A', 'Clarification']),
  correction: note.optional(), photos: z.array(id).max(40).optional(), worksheet: worksheet.optional(),
  safety: safety.optional(), ratings: ratings.optional(), designPass: z.boolean().optional(), costs: costs.optional(),
})

const decision = z.strictObject({
  outcome: z.enum(['Pass', 'Revise', 'Hold', 'Reject', 'Abandon']), reason: description, next: description,
  responsible: id.optional(), due: z.iso.date().optional(), disposition: note.optional(),
  unaided: z.boolean().optional(), fullLoad: z.boolean().optional(),
})

const prepare = z.strictObject({
  selectedId: id, supportingIds: z.array(id).length(2), approvedPhotos: z.array(id).max(80),
  notes: note, source: z.enum(['tested', 'manual', 'attachment']), attachmentId: id.optional(),
  productionRevision: revision, reviewRevision: revision,
})
const review = { reviewId: id, revision, snapshot: id }

export const trialActionSchema = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('startTrial'), ...start, draftId: id, draftRevision: revision, parentId: id.optional() }),
  z.strictObject({ action: z.literal('forkTrial'), ...start, parentId: id }),
  z.strictObject({ action: z.literal('recordObservation'), ...target, observation }),
  z.strictObject({ action: z.literal('recordDecision'), ...target, decision }),
  z.strictObject({
    action: z.literal('evaluatePanel'), ...target, pairs: z.array(pair).max(100), selection: z.enum(['A', 'B']).optional(),
  }),
  z.strictObject({ action: z.literal('comparePortions'), ...target, sizes: z.array(portion).length(2) }),
  prepare.extend({ action: z.literal('prepareSop') }),
  z.strictObject({ action: z.literal('signReview'), ...review }),
  z.strictObject({ action: z.literal('promoteTrial'), ...review, productionRevision: revision }),
  z.strictObject({ action: z.literal('withdrawSop'), releaseId: id, reason: description }),
  z.strictObject({ action: z.literal('reportDefect'), releaseId: id, reason: description, stepId: id.optional() }),
])

export type TrialAction = z.infer<typeof trialActionSchema>
export type Action<T extends TrialAction['action']> = Extract<TrialAction, { action: T }>
export type ObservationInput = z.infer<typeof observation>
export type DecisionInput = z.infer<typeof decision>
export type SopInput = z.infer<typeof prepare>
