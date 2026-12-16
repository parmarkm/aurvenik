import { z } from 'zod'

export type ShortageLocation = 'bakery' | 'outlet'
export type ShortageTotals = Record<ShortageLocation, { pending: number; missing: number }>

export const shortageDecisionSchema = z.strictObject({
  number: z.int().positive().max(2147483647),
  operationId: z.uuid(),
  decision: z.enum(['found', 'missing']),
  foundQuantity: z.int().positive().optional(),
  reason: z.string().trim().min(1).max(240),
}).refine(input => input.decision === 'found' || input.foundQuantity === undefined)
export type ShortageDecision = z.infer<typeof shortageDecisionSchema>

export type ShortageEvidence = {
  fromShortage?: number
  submissionId: string
  day: string
  name: string
  expected: number
  counted: number
  reportedAt: string
  reportedBy: string
}

export type ShortageReport = ShortageEvidence & {
  number: number
  batch: number
  location: ShortageLocation
  quantity: number
  status: 'pending' | ShortageDecision['decision']
  conflict?: number
  foundQuantity?: number
  decidedBy?: string
  decidedAt?: string
  reason?: string
}

export function unavailableShortage(totals: ShortageTotals | undefined, location: ShortageLocation) {
  const at = totals?.[location]
  return at ? at.pending + at.missing : 0
}
