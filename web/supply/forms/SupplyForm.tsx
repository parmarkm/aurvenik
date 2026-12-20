import { useState, type FormEvent } from 'react'
import type { SupplyChange } from '../../../shared/supply'
import { deliveries, openIssues, type Context } from './choices'
import { DeliveryFields, SpecFields } from './Purchasing'
import { IssueFields, ReconcileFields } from './Trials'
import { InvoiceFields } from './Invoice'
import { readChange } from './readChange'

const controls = {
  delivery: DeliveryFields, issue: IssueFields, reconcile: ReconcileFields, invoice: InvoiceFields, spec: SpecFields,
}

function canReview(context: Context) {
  const action = context.intent.action
  if (action === 'invoice' || action === 'issue') return deliveries(context, action).length > 0
  if (action === 'reconcile') return openIssues(context).length > 0
  return true
}

type Props = Context & { review: (change: SupplyChange) => void }

export function SupplyForm({ review, ...context }: Props) {
  const [error, warn] = useState('')
  const action = context.intent.action
  if (action === 'stock' || action === 'pick' || action === 'file') return null
  const Controls = controls[action]
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    try {
      const change = readChange(context, new FormData(event.currentTarget))
      warn('')
      review(change)
    } catch (cause) {
      warn(cause instanceof Error ? cause.message : 'Review the entry and try again.')
    }
  }
  return <form className="workspace-stack" onSubmit={submit}>
    <Controls {...context}/>
    {error && <p role="alert" className="workspace-error">{error}</p>}
    <button className="primary" disabled={!canReview(context)}>Review changes</button>
  </form>
}
