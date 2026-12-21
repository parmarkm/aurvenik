import type { OtpChange, OtpView } from '../../shared/otpSettings'
import type { StaffIdentity } from '../../shared/staff'

export interface OtpSecrets {
  save(url: string, token: string): Promise<string>
  read(url: string, id: string): Promise<string | undefined>
  remove(id: string): Promise<void>
}

// Only server-side delivery may consume this private record.
export type OtpRuntime = { revision: number; enabled: boolean; url: string; token?: string }

export interface OtpSettingsStore {
  current(): Promise<OtpRuntime>
  save(input: OtpChange, user: StaffIdentity): Promise<OtpView>
}
