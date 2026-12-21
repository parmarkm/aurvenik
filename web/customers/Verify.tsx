import { useState, type FormEvent } from 'react'
import { privacyNotice, type Customer } from '../../shared/customers'
import { time } from '../format'
import { newId } from '../operation'
import { selection, type Change, type CustomerSummary } from './types'
import { useAction } from './useAction'

type Props = Change & { customer: CustomerSummary }
type Challenge = { challengeId: string; expiresAt: string }

function command({ id, revision }: CustomerSummary) {
  return { id, revision, operationId: newId() }
}

function Restart({ error }: { error?: string }) {
  return <p role="alert" className="workspace-error">
    {error} Go back and ask for permission again before requesting a new code.
  </p>
}

function Send({ editor, sent }: { editor: Props; sent: (value: Challenge) => void }) {
  const [allowed, allow] = useState(false)
  const { run, error, retry, deliveryFailed, conflict } = useAction<Challenge>(editor)
  if (deliveryFailed || conflict) return <Restart error={error}/>
  function send() {
    if (allowed) run('/api/customers/otp', { ...command(editor.customer), consent: true, ...privacyNotice }, sent)
  }
  return <>
    <p>Send one code to confirm access to this number. This does not allow order messages or marketing.</p>
    <label className="customer-option"><input type="checkbox" checked={allowed} disabled={editor.busy || retry}
      onChange={e => allow(e.target.checked)}/>Permission to send one code</label>
    {error && <p role="alert" className="workspace-error">{error}</p>}
    <button className="primary" disabled={!allowed || editor.busy} onClick={send}>
      {editor.busy ? 'Sending…' : retry ? 'Retry request' : 'Send code'}
    </button>
  </>
}

function Confirm({ editor, challenge }: { editor: Props; challenge: Challenge }) {
  const { run, error, retry, deliveryFailed, conflict } = useAction<Customer>(editor)
  const [code, setCode] = useState('')
  if (deliveryFailed || conflict) return <Restart error={error}/>
  function confirm(event: FormEvent) {
    event.preventDefault()
    const data = { ...command(editor.customer), challengeId: challenge.challengeId, code }
    run('/api/customers/verify', data, editor.saved)
  }
  return <form className="workspace-stack" onSubmit={confirm}>
    <p>Enter the six-digit code here by {time(challenge.expiresAt)} IST. Keep it out of Ask AI.</p>
    <label className="workspace-label">Verification code
      <input className="workspace-control" type="password" inputMode="numeric" autoComplete="one-time-code"
        value={code} disabled={editor.busy || retry} onChange={e => setCode(e.target.value)} maxLength={6}/>
    </label>
    {error && <p role="alert" className="workspace-error">{error}</p>}
    <button className="primary" disabled={editor.busy || !/^\d{6}$/.test(code)}>
      {editor.busy ? 'Verifying…' : retry ? 'Retry verification' : 'Verify code'}
    </button>
  </form>
}

export function Verify(props: Props) {
  const [challenge, sent] = useState<Challenge>()
  const { display } = selection(props.customer)
  return <>
    <div><h3>Verify phone</h3><p>{display}</p></div>
    {challenge ? <Confirm editor={props} challenge={challenge}/> : <Send editor={props} sent={sent}/>}
    <button className="customer-text" disabled={props.busy} onClick={props.back}>Back to customer</button>
  </>
}
