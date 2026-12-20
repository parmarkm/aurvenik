import type { StaffIdentity, StaffScope } from '../../shared/staff'
import type { Workforce, WorkforceEntry, WorkforceInput } from '../../shared/workforce'

export interface WorkforceService {
  read(): Promise<Workforce>
  save(input: WorkforceInput, actor: string, onCommitted?: (username: string) => void): Promise<WorkforceEntry>
  scope(user: StaffIdentity): Promise<StaffScope | undefined>
}
