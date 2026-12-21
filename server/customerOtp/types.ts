export type OtpTarget = {
  actor: string
  session: string
  id: string
  phone: string
  revision: number
}

export type Delivery = (message: { phone: string; code: string; operationId: string }) => Promise<void>

export class OtpError extends Error {
  constructor(message: string, readonly statusCode: 400 | 409 | 429 | 503) { super(message) }
}

export interface CustomerOtp {
  forget?(customerId: string): void
  send(target: OtpTarget, operationId: string): Promise<{ challengeId: string; expiresAt: string }>
  verify(target: OtpTarget, challengeId: string, code: string, operationId: string): { verifiedAt: string }
}

export function unavailable(): never {
  throw new OtpError('Code delivery unavailable. Continue without verification or try again later.', 503)
}
