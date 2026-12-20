import type { StaffIdentity } from '../../shared/staff'
import type { PayableBook, PayableEntry, PayableInput } from '../../shared/payables'

export interface PayablesService {
  read(user: StaffIdentity): Promise<PayableBook>
  save(input: PayableInput, user: StaffIdentity): Promise<PayableEntry>
}
