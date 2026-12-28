import type { GatewayResult, GatewayTest } from '../../../shared/paymentSettings/simulator'

// A rehearsal adapter supplies status transitions for a fictional charge.
export type GatewaySimulator = (input: GatewayTest) => Promise<GatewayResult>
export const simulatedGateway: GatewaySimulator = async ({ method, outcome }) => ({
  practice: true, method, amount: 100,
  statuses: outcome === 'pending' ? ['pending'] : ['pending', outcome],
})
