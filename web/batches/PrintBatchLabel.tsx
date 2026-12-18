import { Printer } from 'lucide-react'
import { useRef, useState } from 'react'
import type { BatchPlan } from '../../shared/batches'
import type { BatchLabelJob, LabelRequest } from '../../shared/batchLabel'
import { ApiError, requestBatchLabel } from '../api'
import { newId } from '../operation'

type Props = { plan: BatchPlan; updated: (job: BatchLabelJob) => void }

function useLabelPrint({ plan, updated }: Props) {
  const button = useRef<HTMLButtonElement>(null)
  const [busy, lock] = useState(false)
  const [error, warn] = useState('')
  const [retry, keep] = useState<LabelRequest>()
  const revision = plan.labelJob?.attempts.length ?? 0
  async function print() {
    if (busy) return
    lock(true)
    warn('')
    const input = retry ?? { planId: plan.operationId, operationId: newId(), revision }
    try {
      const job = await requestBatchLabel(plan.number, input)
      updated(job)
      keep(undefined)
      if (job.attempts.at(-1)?.operationId !== input.operationId) warn('A newer label was requested. Check the printer.')
      else if (button.current) window.print()
    } catch (err) {
      if (err instanceof ApiError) warn(err.message)
      else { keep(input); warn('Could not verify this request. Retry to check it before printing.') }
    } finally { lock(false) }
  }
  return { busy, retry, revision, error, button, print }
}

export function PrintBatchLabel(props: Props) {
  const { busy, retry, revision, error, button, print } = useLabelPrint(props)
  return <>
    {error ? <p className="batch-error" role="alert">{error}</p>
      : revision > 0 && <p className="label-delivery" role="status">Delivery unconfirmed. Check the paper before reprinting.</p>}
    <button className="secondary" ref={button} disabled={busy} onClick={() => void print()}>
      <Printer size={18}/>{busy ? 'Preparing label…' : retry ? 'Retry label' : revision ? 'Reprint batch label' : 'Print batch label'}
    </button>
  </>
}
