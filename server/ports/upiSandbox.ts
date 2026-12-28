import type { Sale } from '../../shared/contracts'
import type { StaffIdentity } from '../../shared/staff'
import type { SandboxUpiDecision, SandboxUpiStart, SandboxUpiView } from '../../shared/upiSandbox'

export interface SandboxUpiService {
  available(user: StaffIdentity): Promise<{ enabled: boolean }>
  begin(input: SandboxUpiStart, user: StaffIdentity): Promise<SandboxUpiView>
  status(id: string, user: StaffIdentity): Promise<SandboxUpiView>
  cancel(id: string, user: StaffIdentity): Promise<SandboxUpiView>
  finish(id: string, user: StaffIdentity): Promise<Sale>
  list(user: StaffIdentity, id?: string): Promise<SandboxUpiView[]>
  simulate(input: SandboxUpiDecision, user: StaffIdentity): Promise<SandboxUpiView>
}
