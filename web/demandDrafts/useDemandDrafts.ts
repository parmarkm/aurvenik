import { useEffect, useState } from 'react'
import { demandDraftCommand, type DemandDraftCommand, type DemandDraftEvent, type DemandDraftView } from '../../shared/demandDrafts'
import { request } from '../request'
import { usePaymentConfirmation } from '../paymentOps/useConfirmation'

const endpoint = '/api/company/demand-drafts'

export function useDemandDrafts(done: () => void) {
  const [view, show] = useState<DemandDraftView>()
  const [error, explain] = useState('')
  const [status, say] = useState('')
  const [version, update] = useState(0)
  function refresh() { update(n => n + 1) }
  useEffect(() => {
    let active = true
    explain('')
    request<DemandDraftView>(endpoint).then(value => { if (active) show(value) })
      .catch(cause => { if (active) explain(cause.message) })
    return () => { active = false }
  }, [version])
  const approval = usePaymentConfirmation<DemandDraftCommand, DemandDraftEvent>({
    endpoint, key: 'aurvenik.pending.demand-draft.v1', parse: value => demandDraftCommand.parse(value),
    saved: event => {
      done()
      say(event.action === 'receive' ? 'Demand draft recorded and pending clearance.' : event.action === 'clear' ? 'Demand draft cleared.' : 'Demand draft returned.')
      refresh()
    },
  })
  return { view, approval, error, status, refresh }
}
