import { randomUUID } from 'node:crypto'
import { afterEach, expect, test, vi } from 'vitest'
import { configuredDelivery } from './index'

const url = 'https://example.invalid/delivery'
const token = randomUUID()
const message = { phone: '+12025550129', operationId: randomUUID(), code: '087123' }

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

function setup() {
  const send = vi.fn<typeof fetch>()
  vi.stubGlobal('fetch', send)
  vi.stubEnv('AURVENIK_CUSTOMER_OTP_TOKEN', token)
  vi.stubEnv('AURVENIK_CUSTOMER_OTP_URL', url)
  return send
}

test('CUS-05 · no traffic without explicit HTTPS delivery URL and separate bearer token', () => {
  const send = setup()
  for (const invalid of [undefined, 'gateway', 'http://example.invalid', url + '?key=secret', url + '#x', 'https://name@example.invalid']) {
    vi.stubEnv('AURVENIK_CUSTOMER_OTP_URL', invalid)
    expect(configuredDelivery()).toBeUndefined()
  }
  vi.stubEnv('AURVENIK_CUSTOMER_OTP_URL', url)
  for (const invalid of [undefined, '', 'invalid\nheader']) {
    vi.stubEnv('AURVENIK_CUSTOMER_OTP_TOKEN', invalid)
    expect(configuredDelivery()).toBeUndefined()
  }
  expect(send).not.toHaveBeenCalled()
})

test('CUS-05 · gateway only receives its scoped payload and a retry identifier', async () => {
  const send = setup()
  send.mockResolvedValue(new Response('{ "ok": true }'))
  const extra = { ...message, name: 'Private', actor: 'Never send' }
  await configuredDelivery()!(extra)
  expect(send).toHaveBeenCalledExactlyOnceWith(new URL(url), {
    method: 'POST', cache: 'no-store', redirect: 'error', signal: expect.any(AbortSignal),
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', 'Idempotency-Key': message.operationId },
    body: JSON.stringify({ phone: message.phone, code: message.code, operationId: message.operationId }),
  })
})

test('CUS-05 · redirects, overlong, ambiguous or missing responses and transport errors fail closed', async () => {
  const send = setup()
  const delivery = configuredDelivery()!
  for (const [status, body] of [
    [302, '{"ok":true}'], [400, '{"ok":true}'], [200, ''], [200, '{"ok":false}'],
    [200, '{"ok":"true"}'], [200, '{"ok":false,"ok":true}'], [200, ' '.repeat(1024) + '{"ok":true}'],
  ] as const) {
    send.mockResolvedValueOnce(new Response(body, { status }))
    await expect(delivery(message)).rejects.toMatchObject({ statusCode: 503 })
  }
  send.mockRejectedValueOnce(new Error('Leaked ' + token))
  await expect(delivery(message)).rejects.toThrow(/^Code delivery unavailable\./)
})
