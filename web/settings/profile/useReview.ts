import { useEffect, useRef, useState } from 'react'
import { profileInputSchema, type Fields, type ProfileInput, type ProfileSnapshot } from '../../../shared/profile'
import type { ProfileIntent } from '../../../shared/profilePrompt'
import { newId } from '../../operation'
import { ApiError, request } from '../../request'

export type EditProps = {
  data: ProfileSnapshot
  intent: ProfileIntent
  mark: (dirty: boolean) => void
  refresh: (success?: boolean) => Promise<void>
}
type Status = 'draft' | 'saving' | 'uncertain' | 'stale'

function nonempty(values: Fields) {
  return Object.fromEntries(Object.entries(values).filter(([, v]) => v.trim()))
}

function useApproval(refresh: EditProps['refresh']) {
  const present = useRef(true)
  useEffect(() => {
    present.current = true
    return () => { present.current = false }
  }, [])
  const [status, set] = useState<Status>('draft')
  const [review, approve] = useState<ProfileInput>()
  const [message, report] = useState('')
  async function confirm() {
    if (!review || status === 'saving') return
    set('saving')
    try {
      await request('/api/company/profile', review, 'PUT')
      if (present.current) await refresh()
    } catch (error) {
      if (error instanceof ApiError && error.status < 500) {
        report(error.message)
        set(error.status === 409 ? 'stale' : 'draft')
        approve(undefined)
      } else set('uncertain')
    }
  }
  return { status, message, report, confirm, review, approve }
}

function useDraft(props: EditProps, approval: ReturnType<typeof useApproval>) {
  const { intent, data, mark } = props
  const original = data.records.find(row => row.section === intent.section)?.values ?? {}
  const [draft, edit] = useState<Fields>()
  const last = useRef<ProfileIntent | undefined>(undefined)
  const change = (values?: Fields) => {
    edit(values)
    approval.report('')
    approval.approve(undefined)
    mark(!!values)
  }
  useEffect(() => {
    if (last.current === intent || approval.status !== 'draft') return
    last.current = intent
    if (intent.values) change({ ...(draft ?? original), ...intent.values })
  }, [intent])
  return { values: draft ?? original, original, change, dirty: !!draft }
}

export function useReview(props: EditProps) {
  const approval = useApproval(props.refresh)
  const draft = useDraft(props, approval)
  function preview() {
    const companyId = props.data.company?.id
    const result = profileInputSchema.safeParse({
      id: newId(), revision: props.data.revision, companyId, recordId: companyId,
      section: props.intent.section, values: nonempty(draft.values),
    })
    if (!result.success) return approval.report(result.error.issues[0].message)
    const keys = new Set([...Object.keys(result.data.values), ...Object.keys(draft.original)])
    if (![...keys].some(key => result.data.values[key] !== draft.original[key])) {
      return approval.report('No changes to save.')
    }
    approval.report('')
    approval.approve(result.data)
  }
  return { ...draft, ...approval, preview }
}

export type Editor = ReturnType<typeof useReview>
