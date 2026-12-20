import { z } from 'zod'
import { formulaSchema } from '../formula'
import { materialCodeSchema } from '../materialCatalog'
import { trialActionSchema } from '../trials'

const key = z.string().trim().min(1).max(150).regex(/^[^\p{Cc}]+$/u)
const text = z.string().trim().min(1).max(500)
const association = z.strictObject({ action: z.literal('linkTrialIssue'), issueId: z.uuid(), runId: z.uuid(), reason: text })
const importSelection = z.strictObject({
  action: z.literal('commitReference'), token: key, digest: z.string().regex(/^[a-f0-9]{64}$/),
  skus: z.array(key).min(1).max(2000).refine(rows => new Set(rows).size === rows.length),
  mappings: z.record(key, materialCodeSchema),
})
const saveDraft = z.strictObject({
  action: z.enum(['saveDraft', 'saveProgramme']), formula: formulaSchema, reason: text, expected: z.int().nonnegative(),
  referenceId: key.optional(), parentTrialId: key.optional(), legacyId: key.optional(), legacyRevision: z.int().positive().optional(),
})
const evidence = z.strictObject({
  action: z.literal('attachEvidence'), type: z.enum(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
  caption: text, source: text, data: z.string().min(1).max(4 * Math.ceil(4 * 1024 * 1024 / 3)),
  crop: z.enum(['full', 'square', 'centre', 'full90', 'square90', 'centre90',
    'full180', 'square180', 'centre180', 'full270', 'square270', 'centre270']).optional(),
  runId: key.optional(), stepId: key.optional(), batchId: key.optional(),
  angle: z.enum(['top', 'side', 'cut']).optional(), ruler: z.boolean().optional(),
}).refine(row => !row.angle || (row.runId && row.batchId && row.type.startsWith('image/')), 'Choose the batch and a photograph.')

export const studioSchema = z.strictObject({
  operationId: z.uuid(), siteId: z.uuid(), revision: z.int().nonnegative(),
  change: z.discriminatedUnion('action', [association, importSelection, saveDraft, evidence, trialActionSchema]),
})
