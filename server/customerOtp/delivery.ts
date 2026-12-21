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

function endpoint(raw?: string) {
  if (!raw || !URL.canParse(raw)) return
  const url = new URL(raw)
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) return
  return url
}

export function configuredDelivery(): Delivery | undefined {
  const url = endpoint(process.env.AURVENIK_CUSTOMER_OTP_URL)
  const token = process.env.AURVENIK_CUSTOMER_OTP_TOKEN
  if (!url || !token || !/^[!-~]+$/.test(token)) return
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
