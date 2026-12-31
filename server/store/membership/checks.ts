import { createHash, randomUUID } from 'node:crypto'
import { normalizePhone } from '../../../shared/customers'
import { resolveMember } from '../../../modules/membership'
import type { MemberRequest, MemberResult } from '../../../shared/membership'
import type { MemberDirectory } from '../../ports/members'

type Location = Parameters<MemberDirectory>[0]
type Match = NonNullable<ReturnType<typeof resolveMember>>
type Check = { basket: string; scope: string; evidence: string; ref: string; expires: number; verified: boolean }
type Search = Exclude<MemberRequest, { action: 'end' }>

export function digest(...facts: unknown[]) {
  return createHash('sha256').update(JSON.stringify(facts)).digest('hex')
}

function blocked(reason: 'changed' | 'occupied' | 'offline' | 'unconfirmed'): MemberResult {
  return { status: 'unavailable', reason }
}

function compare(input: Search, current: Check | undefined, scope: string, match: Match, now: number, basket: string) {
  const evidence = digest(input.lookup, match.evidence)
  const same = current?.scope === scope && current.evidence === evidence
  if (input.action === 'verify') {
    if (!same || input.reviewRef !== current.ref) return blocked('changed')
    return { ...current, verified: true }
  }
  if (same) return current
  if (current?.verified) return blocked('occupied')
  return { basket, scope, evidence, ref: randomUUID(), expires: now + 300_000, verified: false }
}

function identify(read: MemberDirectory, location: Location, lookup: Search['lookup']) {
  try {
    const match = resolveMember(read(location), lookup)
    if (!match || match.evidence.some(row => normalizePhone(row.verifiedMobile!) !== row.verifiedMobile)) {
      return blocked('unconfirmed')
    }
    return match
  } catch {
    // A replacement reader can fail. Never return private exception details.
    return blocked('offline')
  }
}

// One short-lived check per exact basket. Never retain a directory row,
// lookup value or session credential. No await between comparison and publication.
export class MemberChecks {
  private readonly checks = new Map<string, Check>()

  constructor(private readonly read?: MemberDirectory) {}

  review(input: MemberRequest, location: Location, scope: string, now: number): MemberResult {
    for (const [key, check] of this.checks) if (check.expires <= now) this.checks.delete(key)
    const { items, ...order } = input.basket
    const key = digest(location, order.operationId)
    const basket = digest(order, [...items].sort((a, b) => a.productId.localeCompare(b.productId, 'en')))
    const saved = this.checks.get(key)
    const current = saved?.basket === basket ? saved : undefined
    if (input.action === 'end') {
      if (saved && (!current || current.ref !== input.reviewRef || current.scope !== scope)) return blocked('changed')
      this.checks.delete(key)
      return { status: 'ended' }
    }
    if (!this.read) return blocked('offline')
    const match = identify(this.read, location, input.lookup)
    if ('status' in match) return match
    const next = compare(input, current, scope, match, now, basket)
    if ('status' in next) return next
    this.checks.set(key, next)
    const status = input.action === 'verify' ? 'verified' : 'match'
    return { status, ...match.view, reviewRef: next.ref, seconds: Math.ceil((next.expires - now) / 1000) }
  }
}
