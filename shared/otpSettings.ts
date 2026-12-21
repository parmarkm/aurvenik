import { z } from 'zod'

const endpointMessage = 'Enter an HTTPS gateway URL without credentials, query parameters or fragments.'

function validEndpoint(value: string) {
  if (!/^https:\/\/[^/]/i.test(value) || /[\s\\?#\p{Cc}\p{Cf}]/u.test(value)) return false
  if (value.slice(8).split('/')[0].includes('@') || !URL.canParse(value)) return false
  const url = new URL(value)
  return !!url.hostname && !url.username && !url.password && url.port !== '0'
}

export const gatewayUrl = z.string().trim().min(1, endpointMessage).max(2048, endpointMessage)
  .refine(validEndpoint, endpointMessage)
export const gatewayToken = z.string().max(4096, 'The gateway token is too long.')
  .regex(/^[!-~]+$/, 'Enter the gateway token without spaces or the Bearer prefix.')

const revision = z.strictObject({ operationId: z.uuid(), revision: z.int32().nonnegative() })
export const otpChangeSchema = z.discriminatedUnion('enabled', [
  revision.extend({ enabled: z.literal(false) }),
  revision.extend({ enabled: z.literal(true), url: gatewayUrl, token: gatewayToken.optional() }),
])

export type OtpChange = z.infer<typeof otpChangeSchema>
export type OtpView = { revision: number; enabled: boolean; url: string; hasToken: boolean }

export class OtpSettingsError extends Error {
  constructor(message: string, readonly statusCode: 400 | 403 | 409 | 503 = 400) { super(message) }
}
