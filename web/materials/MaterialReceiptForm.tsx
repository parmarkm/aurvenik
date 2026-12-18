import { useState, type FormEvent } from 'react'
import { findMaterial, looksLikeMaterialCode, materialByCode, type MaterialItem } from '../../shared/materialCatalog'
import { materialReceiptPrompt, materialReceiptSchema, type MaterialReceiptInput } from '../../shared/materials'
import { ApiError } from '../api'
import { Modal } from '../Modal'
import { newId } from '../operation'
import { usePromptRoute } from '../PromptRoute'
import { MaterialPicker } from './MaterialPicker'
import { commitReceipt, pendingReceipt } from './receiptRecovery'

const empty = { kind: 'ingredient' as MaterialReceiptInput['kind'], name: '', quantity: '' }

function useDeliveryDraft(items: MaterialItem[]) {
  const [pending, setPending] = useState(pendingReceipt)
  const [visible, show] = useState(!!pending)
  const [draft, setDraft] = useState(() => pending ? { kind: pending.kind, name: pending.name, quantity: String(pending.quantity) } : empty)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  function start(next: typeof empty) {
    show(true)
    if (pending || busy) return setError('Finish the pending receipt before entering another delivery.')
    setError('')
    setDraft(next)
  }
  function fill(text: string) {
    const proposal = materialReceiptPrompt(text)
    if (!proposal) return
    const match = findMaterial(items, proposal.kind, proposal.name)
    start({ ...proposal, name: match?.name ?? proposal.name, quantity: String(proposal.quantity) })
  }
  function open(item?: MaterialItem) {
    start(item ? { kind: item.kind, name: item.name, quantity: '' } : empty)
  }
  usePromptRoute({ task: 'materials', submit: fill })
  return { pending, setPending, draft, setDraft, busy, setBusy, error, setError, fill, open, visible, close: () => show(false) }
}

function receiptInput(draft: typeof empty, item?: MaterialItem) {
  return { ...draft, name: item?.name ?? draft.name, quantity: Number(draft.quantity), operationId: newId() }
}

function matchReceipt(items: MaterialItem[], { draft, pending }: ReturnType<typeof useDeliveryDraft>) {
  const item = findMaterial(items, draft.kind, draft.name)
  const wrongKind = !pending && !item && materialByCode(items, draft.name)?.kind
  const unknownCode = !pending && !item && looksLikeMaterialCode(draft.name)
  return { item, wrongKind, unknownCode }
}

export function useDelivery(items: MaterialItem[], saved: (name: string) => void) {
  const state = useDeliveryDraft(items)
  const { busy, pending, draft, setPending, setBusy, setError, close } = state
  const { item, wrongKind, unknownCode } = matchReceipt(items, state)
  async function confirm(event: FormEvent) {
    event.preventDefault()
    if (busy || wrongKind || unknownCode) return
    const parsed = materialReceiptSchema.safeParse(pending ?? receiptInput(draft, item))
    if (!parsed.success) return setError('Enter a material name and a positive whole quantity.')
    setPending(parsed.data)
    setBusy(true)
    setError('')
    try {
      const result = await commitReceipt(parsed.data)
      setPending(undefined)
      close()
      saved(result.name)
    } catch (cause) {
      setPending(pendingReceipt())
      setError(cause instanceof ApiError && cause.status < 500 ? cause.message : 'Receipt unconfirmed. Retry the same receipt.')
    } finally { setBusy(false) }
  }
  return { ...state, items, item, wrongKind, unknownCode, confirm }
}

type Delivery = ReturnType<typeof useDelivery>

function ReceiptFields({ items, draft, setDraft, pending }: Delivery) {
  return <fieldset className="workspace-stack" disabled={!!pending}>
    <label className="workspace-label">Material type
      <select className="workspace-control" value={draft.kind} onChange={event =>
        setDraft({ ...empty, kind: event.target.value === 'packaging' ? 'packaging' : 'ingredient' })}>
        <option value="ingredient">Ingredient</option><option value="packaging">Packaging</option>
      </select>
    </label>
    <label className="workspace-label" onKeyDown={event => { if (event.key === 'Enter') event.preventDefault() }}>Material name
      <MaterialPicker label="Material name" items={items} kind={draft.kind} value={draft.name}
        change={name => setDraft({ ...draft, name })} required/>
    </label>
    <label className="workspace-label">Quantity ({draft.kind === 'ingredient' ? 'g' : 'units'})
      <input className="workspace-control" required type="number" min="1" max="100000000" step="1"
        value={draft.quantity} onChange={event => setDraft({ ...draft, quantity: event.target.value })}/>
    </label>
  </fieldset>
}

function ReceiptNotice({ pending, draft, item, wrongKind, unknownCode }: Delivery) {
  if (pending || !draft.name.trim()) return null
  if (wrongKind) return <p className="workspace-error" role="alert">This code belongs to {wrongKind} stock. Check the material type.</p>
  if (unknownCode) return <p className="workspace-error" role="alert">Unknown code. Check the material or add it first.</p>
  if (!item) return <p className="workspace-error" role="status">Unlisted material. Confirming creates a new name with unpriced stock.</p>
  return <p className="material-record">{item.code} · {item.name}</p>
}

export function MaterialReceiptForm({ form }: { form: Delivery }) {
  const { visible, confirm, close, pending, busy, error, wrongKind } = form
  if (!visible) return null
  return <Modal title="Receive materials" close={busy ? undefined : close}>
    <form className="workspace-stack material-receipt" onSubmit={confirm}>
      <p>Use this quick receipt for unpriced ingredients or packaging. For invoices, costs and lots, use Purchase bills. Record each delivery once.</p>
      <ReceiptFields {...form}/>
      <ReceiptNotice {...form}/>
      {error && <p className="workspace-error" role="alert">{error}</p>}
      <div className="actions material-actions">
        <button className="secondary" disabled={busy} type="button" onClick={close}>{pending ? 'Retry later' : 'Cancel'}</button>
        <button className="primary" disabled={busy || !!wrongKind || form.unknownCode}>{busy ? 'Saving…' : pending ? 'Retry receipt' : 'Confirm receipt'}</button>
      </div>
    </form>
  </Modal>
}
