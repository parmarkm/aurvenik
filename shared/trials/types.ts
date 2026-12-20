import type { Formula } from '../formula'
import type { ReferenceWorksheet } from '../reference'
import type { StaffIdentity } from '../staff'
import type { Draft, Evidence } from '../trialTypes'
import type { DecisionInput, ObservationInput, SopInput } from './actions'
import type { GuestPair, PortionSize, Stage } from './protocol'

export type TrialIssueSnapshot = {
  issueId: string
  receiptId: string
  reconciliationId: string
  code: string
  lot: string
  expiry?: string
  specId?: string
  unit: 'mg' | 'count'
  issued: number
  returned: number
  discarded: number
  operator: string
  issuedAt: string
  reconciledAt: string
  reconciledBy: string
  safe: boolean
}

export type TrialContext = {
  actor: StaffIdentity
  siteId: string
  now: string
  operationId: string
  drafts: Draft[]
  evidence: Evidence[]
  issues?: TrialIssueSnapshot[]
  digest: (s: string) => string
  randomInt: (min: number, max: number) => number
  worksheets?: (referenceId: string, productId: string) => ReferenceWorksheet[]
}

type Stamp = { operator: string; at: string }
export type Observation = ObservationInput & Stamp & { id: string; issues?: TrialIssueSnapshot[] }
export type Decision = DecisionInput & Stamp & { snapshot: string }
export type TrialRun = {
  id: string
  revision: number
  siteId: string
  sku: string
  version: string
  batchId: string
  stage: Stage
  branch: 'A' | 'B'
  protocol: 'NuArk R04'
  load: string
  change: string
  draftId: string
  draftRevision: number
  referenceId?: string
  parentId?: string
  comparisonId?: string
  selectionId?: string
  formula: Formula
  specHash: string
  chef: string
  startedAt: string
  observations: Observation[]
  decision?: Decision
  codes?: { A: string; B: string }
  panel?: Stamp & { pairs: GuestPair[]; selection?: 'A' | 'B'; controlId: string }
  sizes?: PortionSize[]
  portionReview?: Stamp
}

export type Signature = Stamp & {
  role: 'quality' | 'owner' | 'trial' | 'independent' | 'safety'
  snapshot: string
}

export type SopReview = Omit<SopInput, 'reviewRevision'> & Stamp & {
  id: string
  revision: number
  siteId: string
  sku: string
  snapshot: string
  signatures: Signature[]
  approvedId?: string
}

export type SopRelease = {
  id: string
  siteId: string
  sku: string
  revision: number
  version: string
  sopId: string
  review: SopReview
  formula: Formula
  defects: (Stamp & { reason: string; stepId?: string })[]
  effectiveAt: string
  supersedes?: string
  supersededBy?: string
  withdrawal?: Stamp & { reason: string }
}
export type TrialBook = { runs: TrialRun[]; reviews: SopReview[]; releases: SopRelease[] }
