import type { HandoverApproval, Lookup, PickupView, PickupDraft, PickupApproval, PickupReview, BookingStatus } from '../../shared/preorders/counter'
import type { StaffIdentity } from '../../shared/staff'
import type { Approval, Authority, PolicyDraft, PolicyReview, PolicyView } from '../../shared/preorders'

export interface PreorderSettings {
  read(user: StaffIdentity): Promise<PolicyView>
  review(input: PolicyDraft, user: StaffIdentity): Promise<PolicyReview>
  save(input: Approval, user: StaffIdentity): Promise<PolicyView>
  access(user: StaffIdentity): Promise<Authority | null>
}

export interface PickupService {
  handover?(input: HandoverApproval, user: StaffIdentity): Promise<BookingStatus>
  read(user: StaffIdentity): Promise<PickupView>
  lookup(input: Lookup, user: StaffIdentity): Promise<BookingStatus>
  review(input: PickupDraft, user: StaffIdentity): Promise<PickupReview>
  save(input: PickupApproval, user: StaffIdentity): Promise<BookingStatus>
}
