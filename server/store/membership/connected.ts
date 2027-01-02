import { randomUUID } from 'node:crypto'
import type { MemberRequest, MemberResult } from '../../../shared/membership'
import { sessionCurrent } from '../../operator'
import type { MemberDirectory, MemberLookup } from '../../ports/members'
import { digest } from './checks'

type Location = Parameters<MemberDirectory>[0]
type Pending = { reference: string; scope: string; basket: string; proof: string; presenter: string; until: number; verified: boolean }
const changed = { status: 'unavailable', reason: 'changed' } as const

// Neither a raw search key nor the response survives a request. Ask the site
// again for confirmation. A changed match or revoked session cancels disclosure.
export function connectedChecks(lookup: MemberLookup, clock: () => Date) {
  const pending = new Map<string, Pending>()
  return async (input: MemberRequest, location: Location, scope: string): Promise<MemberResult> => {
    const now = clock().getTime()
    for (const [key, row] of pending) if (row.until <= now) pending.delete(key)
    const key = digest(location, input.basket.operationId)
    const current = pending.get(key)
    if (input.action === 'end') {
      if (current && (current.scope !== scope || current.reference !== input.reviewRef)) return changed
      pending.delete(key)
      return { status: 'ended' }
    }
    if (input.action === 'verify' && (!current || current.scope !== scope || current.reference !== input.reviewRef)) return changed
    const basket = digest(input.basket)
    const presenter = digest(scope, input.lookup.value)
    if (current?.verified && current.scope !== scope) return changed
    if (current?.verified && current.basket === basket && current.presenter !== presenter) {
      return { status: 'unavailable', reason: 'occupied' }
    }
    try {
      const result = await lookup(input.lookup)
      if (!result) return { status: 'unavailable', reason: 'unconfirmed' }
      const received = clock().getTime()
      if (!sessionCurrent() || pending.get(key) !== current || received >= (current?.until ?? now + 300000)) return changed
      const proof = digest(presenter, input.basket, input.lookup, result)
      if (input.action === 'verify' && current?.proof !== proof) return changed
      const check = current?.proof === proof ? current : {
        scope, basket, presenter, proof, reference: randomUUID(), until: now + 300000, verified: false,
      }
      const { maskedCard, wallet, displayName, profileBps, preferences } = result
      const view = { maskedCard, wallet, reviewRef: check.reference, seconds: Math.ceil((check.until - received) / 1000) }
      pending.set(key, check)
      if (input.action === 'find') return { ...view, status: 'match' }
      check.verified = true
      return { ...view, status: 'verified', details: { displayName, preferences, rateBps: profileBps, checkout: false } }
    } catch {
      return { status: 'unavailable', reason: 'offline' }
    }
  }
}
