import { useState, type FormEvent } from 'react'
import type { InventoryView, MaterialKind } from '../../shared/inventory'
import { materialIssueSchema, type MaterialIssue } from '../../shared/materialIssue'
import { ApiError } from '../api'
import { Modal } from '../Modal'
import { newId } from '../operation'
import { commitIssue } from './issueRecovery'
import { materialQuantity, sameMaterial } from './stockAction'

export type IssueDraft = {
  name: string; kind: MaterialKind; quantity?: number; reason?: string
  retry?: MaterialIssue
}

type Props = {
  draft: IssueDraft
  view: InventoryView
  close: () => void
  saved: (name: string) => void
}

function issueFields(form: HTMLFormElement, { name, kind }: IssueDraft, revision: string) {
  const fields = new FormData(form)
  return { name, kind, quantity: Number(fields.get('amount')), reason: fields.get('reason'), revision, operationId: newId() }
}

function useIssue({ draft, view, saved }: Props) {
  const [revision] = useState(view.revision)
  const [pending, retry] = useState(draft.retry)
  const [busy, wait] = useState(false)
  const [error, warn] = useState('')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const command = materialIssueSchema.safeParse(pending ?? issueFields(event.currentTarget, draft, revision))
    if (!command.success) return warn('Enter a whole quantity and a reason for this issue.')
    wait(true)
    warn('')
    try {
      const result = await commitIssue(command.data)
      saved(result.name)
    } catch (failure) {
      const rejected = failure instanceof ApiError && [400, 403, 409].includes(failure.status)
      retry(rejected ? undefined : command.data)
      warn(rejected ? failure.message : 'Issue unconfirmed. Check the connection and retry the same entry.')
    } finally { wait(false) }
  }
  return { busy, error, pending, submit }
}

function IssueFields({ draft, disabled, available }: { draft: IssueDraft; disabled: boolean; available: number }) {
  const { kind } = draft
  return <fieldset className="workspace-stack" disabled={disabled}>
    <label className="workspace-label">Issue quantity ({kind === 'ingredient' ? 'g' : 'units'})
      <input className="workspace-control" type="number" name="amount" min="1" max={available}
        step="1" required defaultValue={draft.quantity}/>
    </label>
    <label className="workspace-label">Reason for issue
      <input className="workspace-control" name="reason" required maxLength={200} defaultValue={draft.reason}/>
    </label>
  </fieldset>
}

export function MaterialIssueForm(props: Props) {
  const { draft, close, view } = props
  const { name, kind } = draft
  const { busy, error, pending, submit } = useIssue(props)
  const available = view.balances.find(row => sameMaterial(row, draft))?.available ?? 0
  return <Modal title="Issue stock" close={busy ? undefined : close}>
    <form className="workspace-stack material-receipt" onSubmit={submit}>
      <strong>{name} · {materialQuantity(available, kind)} available</strong>
      <p>For other uses such as a test bake. Sales and production already deduct recipe stock.
        Use Report disposal for waste.</p>
      <IssueFields draft={draft} disabled={!!pending || busy} available={available}/>
      {error && <p className="workspace-error" role="alert">{error}</p>}
      <div className="actions">
        <button className="secondary" type="button" disabled={busy} onClick={close}>{pending ? 'Retry later' : 'Cancel'}</button>
        <button className="primary" disabled={busy || (!pending && available < 1)}>
          {busy ? 'Saving…' : pending ? 'Retry issue' : 'Confirm issue'}
        </button>
      </div>
    </form>
  </Modal>
}
