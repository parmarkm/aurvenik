import type { Reference } from '../../shared/reference'
import type { StaffIdentity } from '../../shared/staff'
import type { StudioBook, StudioInput, StudioPreview, StudioReceipt } from '../../shared/studio'

export interface StudioService {
  read(siteId: string | undefined, user: StaffIdentity): Promise<StudioBook>
  preview(file: Buffer, siteId: string, user: StaffIdentity): Promise<StudioPreview>
  cancel(token: string, user: StaffIdentity): Promise<void>
  save(input: StudioInput, user: StaffIdentity): Promise<StudioReceipt>
  reference(id: string, user: StaffIdentity): Promise<Reference>
  file(id: string, user: StaffIdentity): Promise<{ type: string; data: string }>
}
