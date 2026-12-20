import type { RuleDraft } from '../../../shared/tax'

export const evidence = {
  authority: 'Authority', source: 'Source reference', jurisdiction: 'Jurisdiction',
  conditions: 'Conditions', example: 'Worked example', reviewer: 'Reviewer',
} satisfies Partial<Record<keyof RuleDraft, string>>
export const evidenceFields = Object.keys(evidence) as (keyof typeof evidence)[]
