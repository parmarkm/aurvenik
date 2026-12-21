import { gatewayToken, gatewayUrl } from '../../shared/otpSettings'
import { unavailable, type Delivery } from './types'

// Require an explicit gateway acknowledgement, without retaining arbitrary response bodies.
async function confirmed(response: Response) {
  if (!response.ok || !response.body) {
    await response.body?.cancel()
    return false
  }
  const reader = response.body.getReader()
  let body = ''
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      if (body.length + value.byteLength > 1024) return false
      body += Buffer.from(value).toString('latin1')
    }
    return /^[ \n\r\t]*\{[ \n\r\t]*"ok"[ \n\r\t]*:[ \n\r\t]*true[ \n\r\t]*\}[ \n\r\t]*$/.test(body)
  } finally {
    await reader.cancel()
  }
}

export type OtpGateway = { url: string; token: string }

export function environmentGateway(): OtpGateway | undefined {
  const url = gatewayUrl.safeParse(process.env.AURVENIK_CUSTOMER_OTP_URL)
  const token = gatewayToken.safeParse(process.env.AURVENIK_CUSTOMER_OTP_TOKEN)
  if (url.success && token.success) return { url: url.data, token: token.data }
}

export function configuredDelivery(source = environmentGateway()): Delivery | undefined {
  if (!source || !gatewayUrl.safeParse(source.url).success || !gatewayToken.safeParse(source.token).success) return
  const url = new URL(source.url)
  const token = source.token
  return async ({ phone, code, operationId }) => {
    try {
      const response = await fetch(url, {
        method: 'POST', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(5000),
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token, 'Idempotency-Key': operationId },
        body: JSON.stringify({ phone, code, operationId }),
      })
      if (await confirmed(response)) return
    } catch {
      // Do not expose the phone, provider errors, credentials or code through an exception.
    }
    unavailable()
  }
}
