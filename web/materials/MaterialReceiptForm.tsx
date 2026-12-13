import { useState, type FormEvent } from 'react'
import { materialReceiptPrompt, materialReceiptSchema, type MaterialReceiptInput } from '../../shared/materials'
import { ApiError } from '../api'
import { commitReceipt, pendingReceipt } from './receiptRecovery'
import { newId } from '../operation'
import { usePromptRoute } from '../PromptRoute'

const empty = { kind: 'ingredient' as MaterialReceiptInput['kind'], name: '', quantity: '' }

export function MaterialReceiptForm({ saved }: { saved: (name: string) => void }) {
  const [pending, setPending] = useState(pendingReceipt)
  const [draft, setDraft] = useState(() => pending ? { kind: pending.kind, name: pending.name, quantity: String(pending.quantity) } : empty)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  usePromptRoute({ task: 'materials', submit: text => {
    const proposal = materialReceiptPrompt(text)
    if (proposal && !pending) setDraft({ ...proposal, quantity: String(proposal.quantity) })
  } })

  async function confirm(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    const parsed = materialReceiptSchema.safeParse(pending ?? { ...draft, quantity: Number(draft.quantity), operationId: newId() })
    if (!parsed.success) return setError('Enter a material name and a positive whole quantity.')
    setPending(parsed.data)
    setBusy(true)
    setError('')
    try {
      const result = await commitReceipt(parsed.data)
      setPending(undefined)
      setDraft(empty)
      saved(result.name)
    } catch (cause) {
      setPending(pendingReceipt())
      setError(cause instanceof ApiError && cause.status < 500 ? cause.message : 'Receipt unconfirmed. Retry the same receipt.')
    } finally { setBusy(false) }
  }

  return <form className="workspace-stack material-receipt" onSubmit={confirm}>
    <fieldset className="workspace-fields" disabled={!!pending}>
      <label className="workspace-label">Material type<select className="workspace-control" value={draft.kind} onChange={event =>
        setDraft({ ...draft, kind: event.target.value === 'packaging' ? 'packaging' : 'ingredient' })}>
        <option value="ingredient">Ingredient</option><option value="packaging">Packaging</option>
      </select></label>
      <label className="workspace-label">Material name<input className="workspace-control" required maxLength={64} value={draft.name} onChange={event => setDraft({ ...draft, name: event.target.value })}/></label>
      <label className="workspace-label">Quantity ({draft.kind === 'ingredient' ? 'g' : 'units'})<input className="workspace-control" required type="number" min="1" max="100000000" step="1"
        value={draft.quantity} onChange={event => setDraft({ ...draft, quantity: event.target.value })}/></label>
    </fieldset>
    <button className="primary" disabled={busy}>{busy ? 'Saving…' : pending ? 'Retry receipt' : 'Confirm receipt'}</button>
    {error && <p className="workspace-error" role="alert">{error}</p>}
  </form>
}
