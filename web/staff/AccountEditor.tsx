import { useRef, useState } from 'react'
import type { DirectoryInput } from '../../shared/directory'
import { ApiError, saveAccount } from '../api'
import { Modal } from '../Modal'
import { newId } from '../operation'
import { AccountFields } from './AccountFields'
import { responsibilities, roles, type Edit } from './access'

type Props = { edit: Edit; close: () => void; refresh: (message: string) => void }
const titles = {
  create: 'Add account', role: 'Change role', reset: 'Reset password',
  enable: 'Reactivate account', disable: 'Deactivate account',
}

function Effect({ edit, input }: { edit: Edit; input: DirectoryInput }) {
  if (edit.first) return <p>Staff sign-in will replace local demo access. Keep this password safe.</p>
  if (edit.own) return <p>You’ll sign in again with your new password.</p>
  if (edit.action === 'disable') return <p>Access ends immediately. The account stays in the staff list.</p>
  if (edit.action === 'enable') return <p>Access resumes with the existing password.</p>
  if (edit.action === 'reset') return <p>The new password replaces the current one and ends existing sessions.</p>
  return <p>{responsibilities[input.role]}</p>
}

function Review({ edit, input }: { edit: Edit; input: DirectoryInput }) {
  return <section className="staff-summary workspace-stack">
    <h3>{edit.first ? 'Set up admin' : titles[edit.action]}</h3>
    <div>
      <strong>{input.username}</strong>
      <p>{edit.action === 'role' && edit.before && roles[edit.before.role] + ' → '}{roles[input.role]}</p>
    </div>
    <Effect edit={edit} input={input}/>
  </section>
}

function useConfirmation({ edit, refresh }: Props) {
  const lock = useRef(false)
  const [busy, wait] = useState(false)
  const [error, warn] = useState('')
  const [retry, uncertain] = useState(false)
  async function save(input: DirectoryInput) {
    if (lock.current) return
    lock.current = true
    wait(true)
    warn('')
    try {
      await saveAccount(input)
      if (edit.first || edit.own) return window.location.reload()
      refresh('Saved changes for ' + input.username + '.')
    } catch (cause) {
      const rejected = cause instanceof ApiError && cause.status < 500
      uncertain(!rejected)
      warn(rejected ? cause.message : 'Save unconfirmed. Retry the same change or refresh to check the account.')
    } finally {
      lock.current = false
      wait(false)
    }
  }
  return { busy, error, retry, save }
}

function Confirmation({ input, back, ...props }: Props & { input: DirectoryInput; back?: () => void }) {
  const { busy, error, retry, save } = useConfirmation(props)
  return <Modal title="Review changes" close={busy || retry ? undefined : props.close}>
    <Review edit={props.edit} input={input}/>
    {error && <p role="alert" className="workspace-error">{error}</p>}
    <div className="actions staff-actions">
      {retry ? <button className="secondary" disabled={busy} onClick={() => props.refresh('')}>Refresh</button> :
        <button className="secondary" disabled={busy} onClick={back ?? props.close}>{back ? 'Back' : 'Cancel'}</button>}
      <button className="primary" disabled={busy} onClick={() => void save(input)}>
        {busy ? 'Saving…' : retry ? 'Retry save' : 'Confirm changes'}
      </button>
    </div>
  </Modal>
}

export function AccountEditor(props: Props) {
  const { edit, close } = props
  const [target, setTarget] = useState(edit.target)
  const direct = edit.action === 'enable' || edit.action === 'disable'
  const [input, review] = useState<DirectoryInput | undefined>(() => direct
    ? { ...edit.target, operationId: newId(), revision: edit.revision } : undefined)
  if (input) return <Confirmation {...props} input={input} back={direct ? undefined : () => {
    setTarget({ username: input.username, role: input.role, active: input.active })
    review(undefined)
  }}/>
  return <Modal title={edit.first ? 'Set up admin' : titles[edit.action]} close={close}>
    <AccountFields edit={{ ...edit, target }} review={review}/>
  </Modal>
}
