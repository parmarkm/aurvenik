import type { DemandDraftCommand, DemandDraftEvent, DemandDraftView } from '../../shared/demandDrafts'
import type { StaffIdentity } from '../../shared/staff'

export interface DemandDraftService {
  read(user: StaffIdentity): Promise<DemandDraftView>
  save(command: DemandDraftCommand, user: StaffIdentity): Promise<DemandDraftEvent>
}
