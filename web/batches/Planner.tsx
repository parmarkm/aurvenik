import { useState } from 'react'
import type { BatchInput } from '../../shared/batches'
import { Modal } from '../Modal'
import { PlanDetails } from './PlanDetails'
import { available, displayDate, review, type Basis, type Draft, type Review, type Suggestion } from './model'

type Props = {
  data: Basis
  suggestion?: Suggestion
  close: () => void
  save: (input: BatchInput) => void
  saving: boolean
}

type Fields = { data: Basis; draft: Draft; update: (change: Partial<Draft>) => void }

function PlanFields({ data, draft, update }: Fields) {
  return <div className="batch-fields">
    <label>Menu item
      <select aria-label="Menu item" value={draft.productId} onChange={event => update({ productId: event.target.value })}>
        <option value="">Choose an item with a recipe</option>
        {available(data).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select>
    </label>
    <div>
      <label>Packets
        <input inputMode="numeric" placeholder="1–999" value={draft.quantity}
          onChange={event => update({ quantity: event.target.value })}/>
      </label>
      <label>Expiry after (days)
        <input inputMode="numeric" placeholder="1–365" value={draft.days}
          onChange={event => update({ days: event.target.value })}/>
      </label>
    </div>
    <p>Planned manufacture · {displayDate(data.today)} (IST)</p>
    <p>Use a shelf life verified by your business.</p>
  </div>
}

function useDraft({ data, suggestion }: Props) {
  const [draft, set] = useState({
    productId: suggestion?.productId ?? '',
    quantity: suggestion ? String(suggestion.quantity) : '',
    days: suggestion ? String(suggestion.days) : '',
  })
  const [preview, show] = useState<Review>()
  const [checking, wait] = useState(false)
  const [error, warn] = useState('')
  function update(change: Partial<Draft>) {
    set({ ...draft, ...change })
    warn('')
  }
  async function check() {
    wait(true)
    warn('')
    try { show(await review(data, draft)) }
    catch (err) { warn(err instanceof Error ? err.message : 'Check the plan and retry.') }
    finally { wait(false) }
  }
  return { preview, draft, update, checking, check, error, back: () => show(undefined) }
}

export function Planner(props: Props) {
  const { data, close, save, saving } = props
  const { preview, draft, update, checking, check, error, back } = useDraft(props)
  const busy = checking || saving
  return <Modal title={preview ? 'Review plan' : 'Plan batch'} close={busy ? undefined : close}>
    {preview ? <PlanDetails details={preview.details}/> :
      <fieldset disabled={busy} className="min-w-0">
        <PlanFields data={data} draft={draft} update={update}/>
      </fieldset>}
    {error && <p className="batch-error" role="alert">{error}</p>}
    <p className="batch-note">Saving creates a plan only. Production, labels and stock stay unchanged.</p>
    <div className="actions">
      <button className="secondary" onClick={preview ? back : close} disabled={busy}>{preview ? 'Back' : 'Cancel'}</button>
      {preview ? <button key="save" className="primary" disabled={busy} onClick={() => save(preview.input)}>
        {saving ? 'Saving…' : 'Save plan'}
      </button> : <button key="check" className="primary" onClick={check} disabled={busy}>
        {checking ? 'Checking…' : 'Review plan'}
      </button>}
    </div>
  </Modal>
}
