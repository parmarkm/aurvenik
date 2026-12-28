import { z } from 'zod'

export const gatewayTest = z.strictObject({
  method: z.enum(['upi', 'card']), outcome: z.enum(['pending', 'confirmed', 'failed']),
})
export type GatewayTest = z.infer<typeof gatewayTest>
export type GatewayResult = { practice: true; method: GatewayTest['method']; amount: number; statuses: GatewayTest['outcome'][] }
