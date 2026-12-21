import type { StaffIdentity } from '../../shared/staff'
import type { BillApproval, BillDocument, BillDraft, BillEntry, BillingPreview, BillingView } from '../../shared/billing'

export interface BillingService {
  read(user: StaffIdentity, receipt?: number): Promise<BillingView>
  preview(input: BillDraft, user: StaffIdentity): Promise<BillingPreview>
  save(input: BillApproval, user: StaffIdentity): Promise<BillEntry>
  document(id: string, user: StaffIdentity): Promise<BillDocument>
}
