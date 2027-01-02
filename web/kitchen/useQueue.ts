import { useEffect, useState } from 'react'
import type { kitchenPrompt } from '../../shared/kitchen/prompt'
import { kitchenApproval, type KitchenApproval, type KitchenResult, type KitchenStatus } from '../../shared/kitchen/progress'
import { newId } from '../operation'
import { ApiError, request } from '../request'
import { staffStorageKey } from '../staff-storage'

export type Intent = NonNullable<ReturnType<typeof kitchenPrompt>>
const path = '/api/holds/kitchen'
const storage = () => staffStorageKey('aurvenik.pending.kitchen.v1')
type Review = { ticket: KitchenStatus; command: KitchenApproval }
type Outcome = { saved?: KitchenResult; error?: string; pending?: KitchenApproval }

function recover(): Outcome {
  const key = storage()
  const raw = sessionStorage.getItem(key)
  if (!raw) return {}
  try {
    return { pending: kitchenApproval.parse(JSON.parse(raw)) }
  } catch {
    sessionStorage.removeItem(key)
    return { error: 'Cannot read the last confirmation. Check the ticket and reconcile with the Owner.' }
  }
}

function review(ticket: KitchenStatus): Review | undefined {
  const { number, next, proof } = ticket
  if (!next || !proof) return
  const command = kitchenApproval.parse({ operationId: newId(), number, action: next, proof, confirmed: true })
  return { ticket, command }
}

async function send(command: KitchenApproval): Promise<Outcome> {
  const key = storage()
  try {
    sessionStorage.setItem(key, JSON.stringify(command))
    const saved = await request<KitchenResult>(path, command, 'PUT')
    sessionStorage.removeItem(key)
    return { saved }
  } catch (error) {
    if (error instanceof ApiError && [400, 403, 409].includes(error.status)) {
      sessionStorage.removeItem(key)
      return { error: error.message }
    }
    return { pending: command }
  }
}

type Feed = { rows?: KitchenStatus[]; problem?: string }

function useTickets(number: number | undefined, revision: number, outcome: Outcome) {
  const [feed, update] = useState<Feed>({})
  useEffect(() => {
    let active = true
    const read = number === undefined
      ? request<KitchenStatus[]>(path)
      : request<KitchenStatus>(path + '/' + number).then(ticket => [ticket])
    read.then(rows => {
      if (active) update({ rows })
    }).catch(error => {
      if (!active) return
      update({ problem: error instanceof ApiError ? error.message : 'Cannot reach the counter. Refresh to check the latest ticket.' })
    })
    return () => { active = false }
  }, [number, revision, outcome])
  return { ...feed, clear: () => update({}) }
}

function useReview(intent: Intent, feed: Feed, outcome: Outcome) {
  const [selection, select] = useState<Review>()
  const [warning, warn] = useState('')
  const [propose, consume] = useState(!outcome.pending && !outcome.error)
  // A prompt opens at most one review, even if the dashboard refreshes.
  useEffect(() => {
    if (!propose || !(feed.rows || feed.problem)) return
    consume(false)
    const { action } = intent
    if (action === 'queue' || action === 'ticket' || feed.problem) return
    const row = feed.rows?.find(row => row.number === intent.ticket)
    if (row?.next === action && row.proof) select(review(row))
    else warn('That step is unavailable. Check the current ticket and payment status.')
  }, [propose, intent, feed.rows, feed.problem])

  function choose(row?: KitchenStatus) {
    warn('')
    select(row && review(row))
  }
  const current = !!selection && feed.rows?.some(row => row.number === selection.ticket.number && row.proof === selection.command.proof)
  return { selection, warning, choose, current }
}

export function useQueue(intent: Intent, revision: number) {
  const [outcome, record] = useState(recover)
  const [busy, wait] = useState(false)
  const number = outcome.pending?.number ?? (intent.action !== 'queue' ? intent.ticket : undefined)
  const feed = useTickets(number, revision, outcome)
  const proposal = useReview(intent, feed, outcome)
  async function confirm() {
    const command = outcome.pending ?? (proposal.current && proposal.selection?.command)
    if (busy || !command) return
    wait(true)
    const result = await send(command)
    proposal.choose()
    feed.clear()
    record(result)
    wait(false)
  }
  return { ...feed, ...proposal, ...outcome, busy, confirm }
}
