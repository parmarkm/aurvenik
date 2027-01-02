import { useEffect, useRef, useState } from 'react'
import type { Authority } from '../../shared/preorders'
import type { BookingStatus, Lookup, PickupDraft, PickupReview, PickupView } from '../../shared/preorders/counter'
import type { pickupIntent } from '../../shared/preorders/requests'
import { ApiError, request } from '../request'
import { newId } from '../operation'
import { staffStorageKey } from '../staff-storage'
import { readChange } from './Fields'
import { usePickupStatus } from './usePickupStatus'

export type Intent = ReturnType<typeof pickupIntent>
type Selection = { kind: PickupDraft['change']['kind']; status?: BookingStatus; loaves?: number }
type Proposal = { draft: PickupDraft; value: PickupReview }
const path = '/api/pickups'

export function usePickup(grant: Authority, intent: Intent) {
  const key = staffStorageKey('pickup.' + grant.outletId)
  const form = useRef<HTMLFormElement>(null)
  const [view, load] = useState<PickupView>()
  const [selection, select] = useState<Selection>()
  const [review, propose] = useState<Proposal>()
  const [busy, wait] = useState(false)
  const [error, fail] = useState('')
  const [pending, block] = useState(() => !!localStorage.getItem(key + '.pending'))
  const lock = useRef(false)

  async function run(operation: () => Promise<void>) {
    if (lock.current) return
    lock.current = true
    fail('')
    wait(true)
    try { await operation() } catch (cause) {
      fail(cause instanceof ApiError ? cause.message : 'Connection interrupted. Check the last operation before repeating.')
      if (cause instanceof ApiError && [403, 409].includes(cause.status)) window.dispatchEvent(new Event('aurvenik:preorders'))
    } finally { wait(false); lock.current = false }
  }

  const { reference, result, show, clear, editReference, handover } = usePickupStatus(run, pending, () => {
    select(undefined)
    propose(undefined)
    fail('')
  })

  async function open(next: Selection) {
    const value = await request<PickupView>(path)
    if (grant.revision !== value.revision || grant.directoryRevision !== value.directoryRevision ||
      grant.outletId !== value.outletId || !value.actions.includes(next.kind)) {
      throw new ApiError('Your access changed. Review the current duties.', 409)
    }
    load(value)
    select(next)
  }

  function lookup(input: Lookup) {
    editReference(input.kind === 'recover' ? '' : 'B' + input.reference)
    return run(async () => {
      const row = await request<BookingStatus>(path + '/lookup', input)
      if (input.kind === 'recover') {
        localStorage.removeItem(key + '.pending')
        block(false)
      }
      if ((input.kind === 'fulfil' || input.kind === 'cancel') && row.state === 'open') {
        await open({ kind: input.kind, status: row })
      }
      show(row)
    })
  }

  function begin(next: NonNullable<Intent>) {
    if (lock.current) return
    if (next.action === 'recover') {
      const id = localStorage.getItem(key + '.pending') ?? localStorage.getItem(key)
      if (!id) return fail('No saved operation for this account at this outlet.')
      return lookup({ kind: 'recover', id })
    }
    if (pending) return fail('Resolve the previous operation first.')
    if (next.action === 'review') {
      if (!form.current || selection?.kind !== 'book' || review) return fail('Open a booking draft to review it.')
      return form.current.requestSubmit()
    }
    if (next.action !== 'book') return lookup({ kind: next.action, reference: next.reference })
    editReference('')
    return run(() => open({ kind: 'book', loaves: next.loaves }))
  }

  useEffect(() => { if (intent) void begin(intent) }, [intent])

  function inspect(data: FormData) {
    if (!selection || !view || review || pending) return
    const { companyId, outletId, revision } = view
    return run(async () => {
      const draft = { id: newId(), companyId, outletId, revision, change: readChange(data, selection) }
      const value = await request<PickupReview>(path + '/review', draft)
      propose({ value, draft })
    })
  }

  function confirm() {
    if (!review || pending || lock.current) return
    return run(async () => {
      const { draft, value } = review
      localStorage.setItem(key + '.pending', draft.id)
      block(true)
      try {
        const result = await request<BookingStatus>(path, { ...draft, proof: value.proof }, 'PUT')
        localStorage.setItem(key, draft.id)
        localStorage.removeItem(key + '.pending')
        block(false)
        show(result)
        select(undefined)
      } catch (cause) {
        if (cause instanceof ApiError && [400, 403, 409].includes(cause.status)) {
          localStorage.removeItem(key + '.pending')
          block(false)
        } else select(undefined)
        throw cause
      } finally { propose(undefined) }
    })
  }
  return {
    busy, form, error, view, result, selection, review, pending, confirm, inspect, begin, clear, edit: () => propose(undefined),
    reference, editReference, handover,
  }
}
