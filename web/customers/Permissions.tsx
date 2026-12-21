import { useState, type FormEvent } from 'react'
import { privacyNotice, type CustomerPermissions } from '../../shared/customers'
import { newId } from '../operation'
import { useLeaveWarning } from '../useLeaveWarning'
import { Fields } from './Fields'
import { Details } from './Summary'
import type { Busy, CustomerSummary } from './types'
import { useAction } from './useAction'

type Props = Busy & {
  customer: CustomerSummary
  saved: (value: CustomerSummary) => void
  back: () => void
  find: (phone: string) => void
}

function approval({ id, revision }: CustomerSummary, data: FormData): CustomerPermissions {
  return {
    id, revision, operationId: newId(), ...privacyNotice, consent: true,
    contact: data.has('contact'), campaign: data.has('campaign'),
  }
}

function Review(props: Props & { input: CustomerPermissions; revise: () => void }) {
  const { busy, input, customer, saved } = props
  const { run, error, retry, conflict } = useAction<CustomerSummary>(props)
  const profile = { ...customer.profile, contact: input.contact, campaign: input.campaign }
  return <>
    <h3>Review permissions</h3>
    <Details profile={profile}/>
    {error && <p role="alert" className="workspace-error">{error}</p>}
    {conflict ? <button className="primary" onClick={() => props.find('')}>Find customer again</button>
      : <div className="customer-pair">
        <button className="secondary" disabled={busy || retry} onClick={props.revise}>Edit choices</button>
        <button className="primary" disabled={busy} onClick={() => run('/api/customers/permissions', input, saved)}>
          {busy ? 'Saving…' : retry ? 'Retry save' : 'Save permissions'}
        </button>
      </div>}
  </>
}

function useApproval(props: Props) {
  const [input, stage] = useState<CustomerPermissions>()
  const [dirty, mark] = useState(false)
  useLeaveWarning(dirty)
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    if (data.has('consent')) stage(approval(props.customer, data))
  }
  function change(event: FormEvent<HTMLFormElement>) {
    mark(true)
    const consent = event.currentTarget.elements.namedItem('consent')
    if (consent instanceof HTMLInputElement && event.target !== consent) consent.checked = false
  }
  return { input, change, submit, revise: () => stage(undefined) }
}

export function Permissions(props: Props) {
  const { input, change, submit, revise } = useApproval(props)
  return <>
    <form autoComplete="off" hidden={!!input} onSubmit={submit} onChange={change}>
      <div className="workspace-stack">
        <h3>Customer permissions</h3>
        <Fields profile={props.customer.profile} phone="" permissions/>
        <div className="customer-pair">
          <button type="button" className="secondary" onClick={props.back}>Cancel</button>
          <button className="primary">Review permissions</button>
        </div>
      </div>
    </form>
    {input && <Review {...props} input={input} revise={revise}/>}
  </>
}
