import type { Formula } from './formula'

export type Draft = {
  id: string; revision: number; formula: Formula; reason: string; actor: string; at: string
  referenceId?: string; parentTrialId?: string; legacyId?: string; legacyRevision?: number
}

export type EvidenceTarget = {
  runId?: string; stepId?: string; angle?: 'top' | 'side' | 'cut'
  ruler?: boolean; batchId?: string
}
export type Evidence = EvidenceTarget & {
  crop?: string
  id: string; originalId: string; type: string; caption: string; source: string; actor: string; at: string
}
