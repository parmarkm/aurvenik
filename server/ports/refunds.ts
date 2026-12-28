import type { RefundCommand, RefundEvent, RefundRow } from '../../shared/advanceRefunds'
import type { StaffIdentity } from '../../shared/staff'

export interface RefundService {
  read(user: StaffIdentity): Promise<RefundRow[]>
  save(input: RefundCommand, user: StaffIdentity): Promise<RefundEvent>
}
