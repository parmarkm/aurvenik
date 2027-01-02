import { resolveMember } from '../../../modules/membership'
import type { MemberDiscountRequest } from '../../../shared/memberDiscount'
import { memberRequest, type MemberRequest, type MemberResult } from '../../../shared/membership'
import type { MemberDirectory } from '../../ports/members'
import { digest, MemberChecks } from './checks'

type Location = Parameters<MemberDirectory>[0]
type Proof = { card: string; records: string; binding: string; early: boolean }
type Lease = { ref: string; expires: number; proof?: Proof }
type Rows = ReturnType<MemberDirectory>

function snapshotKey(input: MemberDiscountRequest, location: Location, scope: string, early: boolean) {
  const { items, ...order } = input.basket
  if (early) return digest(location, input.reviewRef, scope, order.operationId, order.service, order.menuRevision, order.holdRevision)
  return digest(location, input.reviewRef, scope, order, [...items].sort((a, b) => a.productId.localeCompare(b.productId, 'en')))
}

// A directory read and the private comparison are synchronous. Capture fingerprints
// from precisely that snapshot, never a second potentially different reader result.
function comparisons(read?: MemberDirectory) {
  let snapshot: Rows | undefined
  const checks = new MemberChecks(read && (location => {
    snapshot = read(location)
    return snapshot
  }))
  return (input: MemberRequest, location: Location, scope: string, now: number) => {
    try {
      const result = checks.review(input, location, scope, now)
      if (input.action !== 'verify' || result.status !== 'verified' || !snapshot) return { result }
      const match = resolveMember(snapshot, input.lookup)
      if (!match) return { result }
      const early = input.basket.items.length === 0
      const binding = snapshotKey(input, location, scope, early)
      const { card, displayName, servicePreferences, profileBps } = match.evidence[0]
      const details = displayName && profileBps
        ? { displayName, preferences: [...(servicePreferences ?? [])], rateBps: profileBps, checkout: true }
        : undefined
      const proof = { card: digest(card), records: digest(match.evidence), binding, early }
      return { result: details ? { ...result, details } : result, proof }
    } finally {
      snapshot = undefined
    }
  }
}

// Keep OB-03B's comparison and original expiry authoritative. Only a successful
// human confirmation upgrades a lease. An end or a different check revokes it.
export function linkedChecks(read?: MemberDirectory) {
  const leases = new Map<string, Lease>()
  const compare = comparisons(read)
  function review(input: MemberRequest, location: Location, scope: string, now: number): MemberResult {
    for (const [key, row] of leases) if (row.expires <= now) leases.delete(key)
    const key = digest(location, input.basket.operationId)
    const prior = leases.get(key)
    const { operationId, service, menuRevision } = input.basket
    // Normalize the original empty order in the same schema order as the scan fingerprint.
    const request = input.action === 'end' && prior?.proof?.early
      ? memberRequest.parse({ ...input, basket: { operationId, service, menuRevision, items: [] } }) : input
    const { result, proof } = compare(request, location, scope, now)
    if (result.status === 'ended') leases.delete(key)
    if (result.status === 'match' || result.status === 'verified') {
      const ref = result.reviewRef
      if (prior?.ref !== ref) leases.set(key, { ref, expires: now + result.seconds * 1000 })
      else if (proof) prior.proof = proof
    }
    return result
  }
  return { review, verified: verifyCurrent(leases, read) }
}

function verifyCurrent(leases: Map<string, Lease>, read?: MemberDirectory) {
  return (input: MemberDiscountRequest, location: Location, scope: string, now: number) => {
    const lease = leases.get(digest(location, input.basket.operationId))
    if (!lease?.proof || !read || lease.expires <= now || lease.proof.binding !== snapshotKey(input, location, scope, lease.proof.early)) return
    const { card, records } = lease.proof
    const rows = read(location)
    const presenter = rows.find(row => digest(row.card) === card)
    if (!presenter) return
    const match = resolveMember(rows, { method: 'id', value: presenter.card })
    if (!match || digest(match.evidence) !== records) return
    const [member, primary] = match.evidence
    return { member, primary, expires: lease.expires }
  }
}
