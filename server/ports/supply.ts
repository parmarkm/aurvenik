import type { StaffIdentity } from '../../shared/staff'
import type { SupplyInput, SupplyBook, SupplyEntry } from '../../shared/supply'

export interface SupplyService {
  read(user: StaffIdentity): Promise<SupplyBook>
  save(input: SupplyInput, user: StaffIdentity): Promise<SupplyEntry>
  file(operationId: string, user: StaffIdentity): Promise<NonNullable<SupplyInput['evidence']>>
}
