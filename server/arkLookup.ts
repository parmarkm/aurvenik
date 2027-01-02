import { createHash, createHmac, randomBytes } from 'node:crypto'
import { z } from 'zod'
import type { MemberLookup } from './ports/members'

const url = 'https://nuark.in/api/membership/counter/lookup'
const projection = z.strictObject({
  version: z.literal(1), status: z.literal('match'), checkout: z.literal(false),
  maskedCard: z.string().regex(/^NUARK-•••[A-Z0-9]{3}$/), wallet: z.enum(['primary', 'family']),
  displayName: z.string().trim().min(1).max(100).regex(/^[^\p{C}<>]+$/u),
  profileBps: z.literal([1000, 1050, 1100, 1150, 1200]), preferences: z.tuple([]),
  revision: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
})

function headers(body: string, secret: Buffer) {
  const digest = 'sha-256=:' + createHash('sha256').update(body).digest('base64') + ':'
  const now = Math.floor(Date.now() / 1000)
  const nonce = randomBytes(16).toString('base64url')
  const fields = '("@method" "@authority" "@target-uri" "content-type" "content-digest")'
  const params = fields + ';created=' + now + ';expires=' + (now + 60) + ';nonce="' + nonce +
    '";keyid="counter-01";alg="hmac-sha256"'
  const base = ['"@method": POST', '"@authority": nuark.in', '"@target-uri": ' + url,
    '"content-type": application/json', '"content-digest": ' + digest, '"@signature-params": ' + params].join('\n')
  const signature = 'sig=:' + createHmac('sha256', secret).update(base).digest('base64') + ':'
  return { 'content-type': 'application/json', 'content-digest': digest, 'signature-input': 'sig=' + params, signature }
}

export function arkLookup(key: string, send: typeof fetch = fetch): MemberLookup {
  const secret = Buffer.from(key, 'base64url')
  if (secret.length !== 32 || secret.toString('base64url') !== key) throw new Error('Check the ARK device configuration.')
  return async ({ method, value }) => {
    const body = JSON.stringify({ version: 1, method, value, adult: true, consent: true })
    const response = await send(url, {
      method: 'POST', body, headers: headers(body, secret), signal: AbortSignal.timeout(12_000),
      credentials: 'omit', redirect: 'error', cache: 'no-store',
    })
    if (response.status === 404) return
    if (response.status !== 200 || !response.headers.get('content-type')?.startsWith('application/json')) {
      throw new Error('ARK unavailable.')
    }
    const match = projection.parse(await response.json())
    if (method !== 'mobile' && !match.maskedCard.endsWith(value.slice(-3))) return
    return match
  }
}
