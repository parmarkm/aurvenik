import { useRef, useState } from 'react'
import type { Employee, Workforce, WorkforceInput, WorkforceEntry } from '../../shared/workforce'
import { Modal } from '../Modal'
import { ApiError, request } from '../request'
import { endpoint } from './useWorkforce'
import { EmployeeSummary } from './People'
import { SiteSummary } from './Sites'

export type Controls = {
  book: Workforce
  close: () => void
  saved: (notice: string) => void
  reload: () => void
}

type Props = Controls & { input: WorkforceInput; prior?: Employee; back: () => void }
type State = 'ready' | 'saving' | 'uncertain' | 'stale' | 'invalid'

function useApproval({ input, saved }: Props) {
  const lock = useRef(false)
  const [state, set] = useState<State>('ready')
  const [error, warn] = useState('')
  async function save() {
    if (lock.current) return
    lock.current = true
    set('saving')
    warn('')
    try {
      const { change } = await request<WorkforceEntry>(endpoint, input, 'PUT')
      saved(change.kind === 'employee' ? 'Saved employee ' + change.employee.code : 'Saved operating sites')
    } catch (cause) {
      const rejected = cause instanceof ApiError && cause.status < 500
      set(!rejected ? 'uncertain' : cause.status === 409 ? 'stale' : 'invalid')
      warn(rejected ? cause.message : 'The save is unconfirmed. Retry this approval to check the result.')
      lock.current = false
    }
  }
  return { state, error, save }
}

function Impact({ input, book, prior }: Props) {
  const { change } = input
  if (change.kind === 'mapping') return <>
    <SiteSummary book={book} mapping={change.mapping}/>
    <p>Each confirmed site is permanent. Check the codes and locations before continuing.</p>
  </>
  return <>
    {prior && <><h3>Current</h3><EmployeeSummary person={prior} book={book}/></>}
    <h3>{prior ? 'After approval' : 'New employee'}</h3>
    <EmployeeSummary person={change.employee} book={book}/>
    {change.employee.username ? <p>The account link is permanent. Affected staff will need to sign in again.
      Only the site duties shown here will be available.</p> : <p>This record does not create a login.</p>}
  </>
}

export function Approval(props: Props) {
  const { state, error, save } = useApproval(props)
  const pending = state === 'saving' || state === 'uncertain'
  const kind = props.input.change.kind === 'mapping' ? 'sites' : 'employee'
  const confirm = state === 'saving' ? 'Saving…' : state === 'uncertain' ? 'Retry approval' : 'Confirm ' + kind
  return <Modal title={'Review ' + kind} close={pending ? undefined : props.close}>
    <div className="workspace-stack people-editor">
      <Impact {...props}/>
      {error && <p role="alert" className="workspace-error">{error}</p>}
      <div className="actions">
        {!pending && <button className="secondary" onClick={props.close}>Cancel</button>}
        {!pending && state !== 'stale' && <button className="secondary" onClick={props.back}>Edit</button>}
        {state === 'stale' ? <button className="primary" onClick={props.reload}>Reload staff</button> :
          <button className="primary" disabled={state === 'saving' || state === 'invalid'} onClick={save}>{confirm}</button>}
      </div>
    </div>
  </Modal>
}
