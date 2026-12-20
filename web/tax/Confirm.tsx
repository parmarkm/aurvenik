import { useRef, useState } from 'react'
import type { CheckInput, RuleInput, TaxBook, TaxRecord, TaxResult, TaxRule } from '../../shared/tax'
import { ApiError, request } from '../request'
import { RuleSummary } from './rules'
import { Explanation } from './check'

export type Approval = { page: 'review'; input: RuleInput } | { page: 'explanation'; input: CheckInput; result: TaxResult }
export type Guards = { mark: (dirty: boolean) => void; block: (busy: boolean) => void }
type Props = {
  book: TaxBook
  approval: Approval
  guards: Guards
  edit: () => void
  cancel: () => void
  reload: () => void
  saved: (entry: TaxRule | TaxRecord) => void
}

type Phase = 'ready' | 'saving' | 'uncertain' | 'stale' | 'invalid'

function failure(error: unknown, report: (message: string) => void): Phase {
  if (!(error instanceof ApiError) || error.status >= 500) {
    report('The outcome is unknown. Retry this same approval to check the saved result.')
    return 'uncertain'
  }
  report(error.message)
  return error.status === 409 ? 'stale' : 'invalid'
}

function useApproval({ approval, guards, saved }: Props) {
  const [phase, change] = useState<Phase>('ready')
  const [error, report] = useState('')
  const lock = useRef(false)
  async function save() {
    if (lock.current) return
    lock.current = true
    guards.block(true)
    change('saving')
    const path = approval.page === 'review' ? 'rules' : 'checks'
    try {
      const row = await request<TaxRule | TaxRecord>('/api/company/tax/' + path, approval.input, 'PUT')
      guards.block(false)
      saved(row)
    } catch (cause) {
      const status = failure(cause, report)
      change(status)
      guards.block(status === 'uncertain')
      lock.current = false
    }
  }
  return { phase, error, save }
}

function Actions(props: Props) {
  const { phase, error, save } = useApproval(props)
  const pending = phase === 'uncertain' || phase === 'saving'
  const label = props.approval.page === 'review' ? 'Confirm GST rule' : 'Save practice check'
  return <section className="workspace-card workspace-stack">
    <p>Confirm the facts, evidence and conditions for this practice record. No live tax will be applied.</p>
    {error && <p role="alert" className="workspace-error">{error}</p>}
    <div className="books-actions">
      {!pending && <button className="secondary" onClick={props.cancel}>Cancel</button>}
      {!pending && phase !== 'stale' && <button className="secondary" onClick={props.edit}>Edit</button>}
      {phase === 'stale' ? <button className="primary" onClick={props.reload}>Reload GST</button>
        : <button className="primary" disabled={phase === 'saving' || phase === 'invalid'} onClick={save}>
          {pending ? phase === 'uncertain' ? 'Retry approval' : 'Saving…' : label}
        </button>}
    </div>
  </section>
}

export function Confirm(props: Props) {
  const { approval, book } = props
  return <>
    {approval.page === 'review' ? <section className="workspace-card workspace-stack">
      <h2>Review GST rule</h2>
      <RuleSummary rule={approval.input.rule} book={book}/>
    </section> : <Explanation document={approval.input.document} result={approval.result}/>}
    <Actions {...props}/>
  </>
}
