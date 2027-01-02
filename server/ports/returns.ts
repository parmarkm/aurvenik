import type { ReturnConfirmation, ReturnRequest, ReturnReview, ReturnSummary, ReturnView } from '../../shared/returns'
import type { StaffIdentity } from '../../shared/staff'

export interface SaleReturnService {
  pending(user: StaffIdentity): Promise<ReturnSummary[]>
  lookup(receipt: number, user: StaffIdentity): Promise<ReturnView>
  review(input: ReturnRequest, user: StaffIdentity): Promise<ReturnReview>
  confirm(input: ReturnConfirmation, user: StaffIdentity): Promise<ReturnView>
}
