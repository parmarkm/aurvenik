import type { StaffIdentity } from '../../shared/staff'
import type { Approval, Authority, PolicyDraft, PolicyReview, PolicyView } from '../../shared/preorders'

export interface PreorderSettings {
  read(user: StaffIdentity): Promise<PolicyView>
  review(input: PolicyDraft, user: StaffIdentity): Promise<PolicyReview>
  save(input: Approval, user: StaffIdentity): Promise<PolicyView>
  access(user: StaffIdentity): Promise<Authority | null>
}
