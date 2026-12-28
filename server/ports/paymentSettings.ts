import type { StaffIdentity } from '../../shared/staff'
import type { Checkout } from '../../shared/contracts'
import type { CounterPayments, PaymentSettingsCommand, PaymentSettingsView } from '../../shared/paymentSettings'
import type { GatewayResult, GatewayTest } from '../../shared/paymentSettings/simulator'

export interface PaymentSettingsService {
  read(user: StaffIdentity): Promise<PaymentSettingsView>
  save(command: PaymentSettingsCommand, user: StaffIdentity): Promise<PaymentSettingsView>
  counter(): Promise<CounterPayments>
  check(input: Checkout): Promise<void>
  simulate(input: GatewayTest, user: StaffIdentity): Promise<GatewayResult>
}
