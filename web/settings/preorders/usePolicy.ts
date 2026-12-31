import { useEffect, useState } from 'react'
import { type PolicyDraft, type PolicyReview, type PolicyView, type PreorderPolicy } from '../../../shared/preorders'
import type { PolicyIntent } from '../../../shared/preorders/prompt'
import { request } from '../../request'
import { newId } from '../../operation'

const endpoint = '/api/settings/preorders'
export function usePolicySection() {
  const [panel, show] = useState<{ intent: PolicyIntent }>()
  const [busy, block] = useState(false)
  return { panel, busy, block, open: (intent?: PolicyIntent) => show(intent && { intent }) }
}

function apply(policy: PreorderPolicy, intent: PolicyIntent) {
  if (intent.action === 'open') return policy
  if (intent.action === 'field') return { ...policy, [intent.name]: intent.required }
  const { role, key, allow } = intent
  const next = new Set(policy.grants[role])
  if (allow) next.add(key)
  else next.delete(key)
  return { ...policy, grants: { ...policy.grants, [role]: [...next] } }
}

export type PolicyProps = { intent: { intent: PolicyIntent }; mark: (dirty: boolean) => void; block: (busy: boolean) => void }

export function usePolicy({ intent, mark, block }: PolicyProps) {
  const [view, show] = useState<PolicyView>()
  const [policy, edit] = useState<PreorderPolicy>()
  const [reason, explain] = useState('')
  const [review, setReview] = useState<{ draft: PolicyDraft; result: PolicyReview }>()
  const [error, fail] = useState('')
  const [saved, notify] = useState('')
  const [busy, wait] = useState(false)
  const [reload, refresh] = useState(0)
  function change(next: PreorderPolicy) {
    mark(true)
    edit(next)
    notify('')
    setReview(undefined)
  }
  useEffect(() => {
    let active = true
    request<PolicyView>(endpoint).then(data => {
      if (!active) return
      show(data)
      edit({ ...data.policy, assigned: data.policy.assigned.filter(a =>
        data.accounts.some(row => row.username === a.username && row.role === a.role)) })
    }).catch(err => { if (active) fail(err.message) })
    return () => { active = false }
  }, [reload])
  useEffect(() => {
    if (view && intent.intent.action !== 'open') change(apply(policy ?? view.policy, intent.intent))
  }, [intent, !!view])
  async function run() {
    if (!view || !policy || busy) return
    wait(true)
    block(true)
    fail('')
    try {
      if (review) {
        const next = await request<PolicyView>(endpoint, { ...review.draft, proof: review.result.proof }, 'PUT')
        show(next)
        edit(next.policy)
        window.dispatchEvent(new Event('aurvenik:preorders'))
        notify('Settings saved · Revision ' + next.revision)
        mark(false)
        explain('')
        setReview(undefined)
      } else {
        const { companyId, outletId, revision, directoryRevision } = view
        const draft = { id: newId(), companyId, outletId, revision, directoryRevision, policy, reason }
        setReview({ draft, result: await request<PolicyReview>(endpoint + '/review', draft) })
      }
    } catch (err) {
      fail((err as Error).message)
    } finally {
      wait(false)
      block(false)
    }
  }
  function reset() {
    fail('')
    setReview(undefined)
    mark(false)
    explain('')
    notify('')
    refresh(n => n + 1)
  }
  return { view, policy, change, reason, explain, review, run, error, saved, busy, reset, back: () => setReview(undefined) }
}
