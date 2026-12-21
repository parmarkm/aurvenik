import { createHmac, randomBytes, randomInt, randomUUID, timingSafeEqual } from 'node:crypto'
import { OtpError, unavailable, type CustomerOtp, type Delivery, type OtpTarget } from './types'

export { OtpError, type CustomerOtp, type Delivery, type OtpTarget } from './types'
export { configuredDelivery, environmentGateway, type OtpGateway } from './delivery'

const lifetime = 5 * 60_000
type Options = { deliver?: Delivery; clock?: () => Date }
type Attempt = { digest: Buffer; verifiedAt?: string }
type Challenge = {
  target: OtpTarget
  id: string
  started: number
  delivered: Promise<boolean>
  state: 'sending' | 'active' | 'closed'
  expected: Buffer
  attempts: Map<string, Attempt>
}
type Pending = Map<string, Challenge>

function conflict(): never {
  throw new OtpError('Code expired, replaced or unavailable. Request a new code.', 409)
}

function incorrect(): never {
  throw new OtpError('Incorrect code. Check the six digits and try again.', 400)
}

function same(a: OtpTarget, b: OtpTarget) {
  return a.actor === b.actor && a.session === b.session && a.id === b.id &&
    a.phone === b.phone && a.revision === b.revision
}

function prune(pending: Pending, now: number) {
  for (const [id, record] of pending) if (now >= record.started + lifetime) pending.delete(id)
}

function allow(pending: Pending, target: OtpTarget, now: number) {
  const all = [...pending.values()]
  const previous = all.filter(row => row.target.phone === target.phone)
  if (all.length >= 1024 || previous.some(row => now < row.started + 60_000) ||
    all.filter(row => row.target.actor === target.actor).length >= 10) {
    throw new OtpError('Too many code requests. Wait before trying again.', 429)
  }
  for (const row of previous) row.state = 'closed'
}

function check(target: OtpTarget, operationId: string) {
  if (!target.actor || !target.session || !target.id || !Number.isSafeInteger(target.revision) ||
      !/^\+[1-9]\d{7,14}$/.test(target.phone) || !operationId) conflict()
}

function createDigest() {
  const key = randomBytes(32)
  return (id: string, code: string) => createHmac('sha256', key).update(id).update(code).digest()
}

function issue(target: OtpTarget, operationId: string, now: number, digest: ReturnType<typeof createDigest>,
  deliver: Delivery): Challenge {
  const id = randomUUID()
  const code = randomInt(1_000_000).toString().padStart(6, '0')
  const phone = target.phone
  // Reserve the request before calling an asynchronous gateway. On failure the
  // same request must never send a second message or produce a usable challenge.
  const delivered = Promise.resolve().then(() => deliver({ phone, code, operationId })).then(() => true, () => false)
  return { target: { ...target }, id, started: now, delivered, state: 'sending', expected: digest(id, code), attempts: new Map() }
}

function accept(record: Challenge, operationId: string, digest: Buffer, now: number) {
  const { attempts } = record
  const prior = attempts.get(operationId)
  if (prior) {
    if (!timingSafeEqual(prior.digest, digest)) conflict()
    if (!prior.verifiedAt) {
      if (attempts.size >= 3) conflict()
      incorrect()
    }
    return { verifiedAt: prior.verifiedAt }
  }
  if (record.state !== 'active' || attempts.size >= 3) conflict()
  if (!timingSafeEqual(record.expected, digest)) {
    attempts.set(operationId, { digest })
    if (attempts.size >= 3) {
      record.state = 'closed'
      conflict()
    }
    incorrect()
  }
  const verifiedAt = new Date(now).toISOString()
  attempts.set(operationId, { digest, verifiedAt })
  record.state = 'closed'
  return { verifiedAt }
}

function reserve(pending: Pending, target: OtpTarget, now: number, operationId: string, create: () => Challenge) {
  prune(pending, now)
  const existing = pending.get(operationId)
  if (existing) {
    if (!same(existing.target, target)) conflict()
    return existing
  }
  if ([...pending.values()].some(item => item.attempts.has(operationId))) conflict()
  allow(pending, target, now)
  const entry = create()
  pending.set(operationId, entry)
  const challengeId = entry.id
  setTimeout(() => {
    if (pending.get(operationId)?.id === challengeId) pending.delete(operationId)
  }, lifetime).unref()
  return entry
}

function findChallenge(pending: Pending, target: OtpTarget, challengeId: string, operationId: string, now: number) {
  prune(pending, now)
  const records = [...pending.values()]
  const row = records.find(item => item.id === challengeId)
  if (!row || !same(row.target, target) || pending.has(operationId)) conflict()
  if (records.some(other => other !== row && other.attempts.has(operationId))) conflict()
  return row
}

function forgetCustomer(pending: Pending, customerId: string) {
  for (const [id, row] of pending) if (row.target.id === customerId) pending.delete(id)
}

export function createCustomerOtp({ deliver, clock = () => new Date() }: Options = {}): CustomerOtp {
  const pending: Pending = new Map()
  const digest = createDigest()
  const send: CustomerOtp['send'] = async (target, operationId) => {
    check(target, operationId)
    if (!deliver) unavailable()
    const now = clock().getTime()
    const row = reserve(pending, target, now, operationId, () => issue(target, operationId, now, digest, deliver))
    if (!await row.delivered) unavailable()
    const expires = row.started + lifetime
    if (row.state === 'closed' || clock().getTime() >= expires) conflict()
    row.state = 'active'
    return { challengeId: row.id, expiresAt: new Date(expires).toISOString() }
  }

  const verify: CustomerOtp['verify'] = (target, challengeId, code, operationId) => {
    check(target, operationId)
    const now = clock().getTime()
    const row = findChallenge(pending, target, challengeId, operationId, now)
    if (typeof code !== 'string' || !/^\d{6}$/.test(code)) incorrect()
    return accept(row, operationId, digest(challengeId, code), now)
  }
  return { send, verify, forget: id => forgetCustomer(pending, id) }
}
