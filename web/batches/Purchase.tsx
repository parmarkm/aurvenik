import { useEffect, useRef, useState, type RefObject } from 'react'
import { usePermission } from '../StaffGate'
import { Modal } from '../Modal'
import { newId } from '../operation'
import { displayDate } from './model'
import { purchaseItem, purchasedItems, reviewPurchase, type PurchaseDraft, type PurchaseReview } from './purchaseDraft'
import { PurchaseDetails } from './PurchaseDetails'
import type { PurchaseState } from './usePurchase'

type Editor = NonNullable<PurchaseState['editor']>
type Fields = {
  items: ReturnType<typeof purchasedItems>
  draft: PurchaseDraft
  update: (patch: Partial<PurchaseDraft>) => void
  today: string
}

function ProductPicker({ items, draft, update, lot }: Fields & { lot: RefObject<HTMLInputElement | null> }) {
  const match = purchaseItem(items, draft)
  function select(id: string) {
    update({ productId: id, barcode: items.find(item => item.id === id)?.barcode ?? '' })
  }
  return <>
    <p className="batch-note">For finished products bought for resale. To accept a bakery delivery, open its dispatched batch.</p>
    <label>Product barcode (optional)
      <input autoFocus inputMode="numeric" placeholder="Scan or type the retail code" value={draft.barcode}
        onFocus={event => event.currentTarget.select()} onChange={event => update({ productId: undefined, barcode: event.target.value })}
        onKeyDown={event => { if (event.key === 'Enter' && match) lot.current?.focus() }}/>
    </label>
    <label>Resale product
      <select aria-label="Resale product" value={match?.id ?? ''} onChange={event => select(event.target.value)}>
        <option value="">Choose a resale product</option>
        {items.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select>
    </label>
    {draft.barcode && !match && <p role="status">No resale product matches this barcode.</p>}
  </>
}

function PurchaseFields(props: Fields) {
  const { draft, update, today } = props
  const lot = useRef<HTMLInputElement>(null)
  return <div className="batch-fields purchase-fields">
    <ProductPicker {...props} lot={lot}/>
    <div className="purchase-lot">
      <label>Supplier lot
        <input ref={lot} maxLength={64} value={draft.lot} onChange={event => update({ lot: event.target.value })}/>
      </label>
      <label>Quantity
        <input inputMode="numeric" placeholder="1–999" value={draft.quantity}
          onChange={event => update({ quantity: event.target.value })}/>
      </label>
    </div>
    <div>
      <label>Manufacture date
        <input type="date" value={draft.manufactured} max={today} onChange={event => update({ manufactured: event.target.value })}/>
      </label>
      <label>Expiry date
        <input type="date" value={draft.expiry} min={today} onChange={event => update({ expiry: event.target.value })}/>
      </label>
    </div>
    <p>Use the dates on the pack. Today is {displayDate(today)} (IST).</p>
  </div>
}

function useDraft({ basis, initial }: Editor, clear: () => void) {
  const [draft, set] = useState(initial)
  const [preview, show] = useState<PurchaseReview>()
  const [error, warn] = useState('')
  function update(change: Partial<PurchaseDraft>) {
    warn('')
    clear()
    set(current => ({ ...current, ...change }))
  }
  function check() {
    try { show(reviewPurchase(basis, draft, newId())) }
    catch (cause) { warn(cause instanceof Error ? cause.message : 'Check the purchase details.') }
  }
  const review = useRef<HTMLDivElement>(null)
  useEffect(() => { if (preview) review.current?.focus() }, [preview])
  return { draft, update, preview, review, check, error, back: () => { clear(); show(undefined) } }
}

function PurchaseEditor({ state, editor }: { state: PurchaseState; editor: Editor }) {
  const { basis } = editor
  const { busy, close, submit, warn } = state
  const { draft, update, preview, review, check, error, back } = useDraft(editor, () => warn(''))
  const items = purchasedItems(basis.menu)
  return <Modal title={preview ? 'Review product receipt' : 'Receive resale product'} close={busy ? undefined : close}>
    {!items.length ? <p>No resale products are set up. Ask the owner to mark a finished menu item as Bought for resale.</p>
      : preview ? <div ref={review} tabIndex={-1} className="workspace-stack">
        <PurchaseDetails {...preview}/>
        <p className="batch-note">Confirm only units physically received. This adds the lot directly to outlet stock.</p>
      </div> : <PurchaseFields items={items} draft={draft} update={update} today={basis.today}/>}
    {(error || state.error) && <p className="batch-error" role="alert">{error || state.error}</p>}
    <div className="actions">
      <button className="secondary" disabled={busy} onClick={preview ? back : close}>{preview ? 'Back' : 'Cancel'}</button>
      {preview ? <button key="confirm" className="primary" disabled={busy} onClick={() => void submit(preview)}>
        {busy ? 'Saving…' : 'Confirm product receipt'}
      </button> : !!items.length && <button key="review" className="primary" onClick={check}>Review product receipt</button>}
    </div>
  </Modal>
}

export function Purchase({ state }: { state: PurchaseState }) {
  const { editor, pending, busy, submit, error } = state
  if (!usePermission('receive')) return null
  if (editor && !pending) return <PurchaseEditor state={state} editor={editor}/>
  return <>
    {error && <p className="batch-error" role="alert">{error}</p>}
    {pending && <div className="batch-recovery">
      <div>
        <b>Product receipt unconfirmed · {pending.name}</b>
        <p>Lot {pending.input.lot} · {pending.input.quantity} units{pending.barcode && ' · ' + pending.barcode}</p>
      </div>
      <button className="primary" disabled={busy} onClick={() => void submit(pending)}>
        {busy ? 'Saving…' : 'Retry product receipt'}
      </button>
    </div>}
  </>
}
