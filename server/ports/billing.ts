import type { AdvanceApproval, AdvanceDraft, AdvanceReceipt, AdvanceReview, AdvanceView } from '../../shared/advances'
import type { StaffIdentity } from '../../shared/staff'
import type { Checkout } from '../../shared/contracts'
import type { PosApproval, PosDraft, PosEntry, PosPreview, PosView } from '../../shared/posBilling'
import type { BillApproval, BillDocument, BillDraft, BillEntry, BillingPreview, BillingView } from '../../shared/billing'

export interface BillingService {
  read(user: StaffIdentity, receipt?: number): Promise<BillingView>
  preview(input: BillDraft, user: StaffIdentity): Promise<BillingPreview>
  save(input: BillApproval, user: StaffIdentity): Promise<BillEntry>
  document(id: string, user: StaffIdentity): Promise<BillDocument>
}

export interface PosBillingService {
  read(user: StaffIdentity): Promise<PosView>
  preview(input: PosDraft, user: StaffIdentity): Promise<PosPreview>
  save(input: PosApproval, user: StaffIdentity): Promise<PosEntry>
  check(input: Checkout, actor: string, session?: string): Promise<void>
}

export interface AdvanceService {
  read(user: StaffIdentity): Promise<AdvanceView>
  preview(input: AdvanceDraft, user: StaffIdentity): Promise<AdvanceReview>
  save(input: AdvanceApproval, user: StaffIdentity): Promise<AdvanceReceipt>
}
