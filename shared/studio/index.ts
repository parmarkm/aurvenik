import type { StaffIdentity } from '../staff'
import type { Site } from '../site'
import type { Reference, ReferenceCounts } from '../reference'
import type { TrialAction, TrialBook } from '../trials'
import type { Draft, Evidence, EvidenceTarget } from '../trialTypes'

export type { Draft, Evidence, EvidenceTarget }
export type StudioMaterial = { code: string; name: string; kind: 'ingredient' | 'packaging'; available: number }
export type ReferenceCard = Pick<Reference, 'digest' | 'scope' | 'master' | 'revision' | 'packageId'> & {
  id: string; actor: string; at: string; skus: string[]; mappings: Record<string, string>
}
export type StudioPreview = {
  token: string; expiresAt: string; digest: string; revision: number; counts: ReferenceCounts
  master: string; scope: string; materials: Reference['materials']
  variants: { sku: string; productId: string; name: string; missing: string[]
    status: 'new' | 'matched' | 'changed' | 'conflict'; differences?: string[] }[]
}
export type IssueLink = { issueId: string; runId: string; reason: string; actor: string; at: string }
export type StudioBook = {
  links: IssueLink[]
  actor: StaffIdentity; sites: Site[]; revision: number; references: ReferenceCard[]
  materials: StudioMaterial[]; evidence: Evidence[]; drafts: Draft[]; trials: TrialBook
}
export type StudioChange = TrialAction
  | { action: 'linkTrialIssue'; issueId: string; runId: string; reason: string }
  | ({ action: 'saveDraft' | 'saveProgramme'; expected: number } & Omit<Draft, 'actor' | 'at' | 'revision' | 'id'>)
  | { action: 'commitReference'; token: string; digest: string; skus: string[]; mappings: Record<string, string> }
  | (EvidenceTarget & { action: 'attachEvidence'; caption: string; source: string
    type: string; data: string; crop?: string })
export type StudioInput = { operationId: string; siteId: string; revision: number; change: StudioChange }
export type StudioReceipt = {
  productionId?: string; productionRevision?: number; sopId?: string; selectedVersionId?: string
  operationId: string; id: string; action: StudioChange['action']; revision: number; at: string
}
export class StudioError extends Error {
  constructor(message: string, readonly statusCode: 400 | 403 | 404 | 409 | 410 | 413 | 422) { super(message) }
}
export { studioSchema } from './schema'
