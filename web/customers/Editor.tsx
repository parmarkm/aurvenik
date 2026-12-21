import { useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { privacyNotice, type Customer, type CustomerInput } from '../../shared/customers'
import { useLeaveWarning } from '../useLeaveWarning'
import type { Change } from './types'
import { prepare } from './prepare'
import { useAction } from './useAction'
import { Details } from './Summary'
import { Fields, NumberWarning } from './Fields'

type Props = Change & { customer: Customer | null; phone: string; permissions: boolean; find: (value: string) => void }

function Review({ editor, input, revise }: { editor: Props; input: CustomerInput; revise: () => void }) {
  const { busy, customer, saved } = editor
  const action = useAction<Customer>(editor)
  const changed = customer && input.profile.phone !== customer.profile.phone
  const title = useRef<HTMLHeadingElement>(null)
  useLayoutEffect(() => { title.current?.focus() }, [])
  return <div className="workspace-stack">
    <h3 ref={title} tabIndex={-1}>Review profile</h3>
    <Details profile={input.profile} privateView={!editor.permissions} verified={changed ? undefined : customer?.verifiedAt}/>
    {changed && <NumberWarning/>}
    {action.error && <p role="alert" className="workspace-error">{action.error}</p>}
    <div className="customer-pair">
      <button className="secondary" disabled={busy || action.retry} onClick={revise}>Edit details</button>
      {action.conflict ? <button className="primary" onClick={() => editor.find(input.profile.phone)}>Find customer again</button>
        : <button className="primary" disabled={busy} onClick={() => action.run('/api/customers', { ...input, ...privacyNotice }, saved, 'PUT')}>
          {busy ? 'Saving…' : action.retry ? 'Retry save' : 'Save customer'}
        </button>}
    </div>
  </div>
}

function useReview(props: Props) {
  const [input, stage] = useState<CustomerInput>()
  const [error, setError] = useState('')
  const [dirty, mark] = useState(false)
  useLeaveWarning(dirty)
  function change(event: FormEvent<HTMLFormElement>) {
    mark(true)
    const consent = event.currentTarget.elements.namedItem('consent')
    if (consent instanceof HTMLInputElement && event.target !== consent) consent.checked = false
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const parsed = prepare(new FormData(event.currentTarget), props.customer, props.permissions)
    if (!parsed.success) {
      const issue = parsed.error.issues[0]
      const field = String(issue.path.at(-1))
      const message = ['birthday', 'anniversary'].includes(field) ? 'Enter a valid month and day as MM-DD.' : issue.message
      setError(field + ' · ' + message)
      return
    }
    setError('')
    stage(parsed.data)
  }
  return { submit, error, input, change, revise: () => stage(undefined) }
}

export function Editor(props: Props) {
  const { customer, permissions, phone } = props
  const review = useReview(props)
  const title = permissions ? 'Customer permissions' : customer ? 'Edit customer' : 'Add customer'
  return <>
    <form autoComplete="off" hidden={!!review.input} onChange={review.change} onSubmit={review.submit}>
      <div className="workspace-stack">
        <h3>{title}</h3>
        <Fields profile={customer?.profile} phone={phone} permissions={permissions}/>
        {review.error && <p role="alert" className="workspace-error">{review.error}</p>}
        <div className="customer-pair">
          <button type="button" className="secondary" onClick={props.back}>Cancel</button>
          <button className="primary">Review profile</button>
        </div>
      </div>
    </form>
    {review.input && <Review input={review.input} editor={props} revise={review.revise}/>}
  </>
}
