import { useState } from 'react'
import { assess, documentSchema, type TaxBook, type TaxDocument, type TaxResult } from '../../../shared/tax'
import { Choice, stateOptions } from './Controls'
import { Facts } from './Facts'
import { Lines } from './Lines'
import { hasGoods, input, startDraft, type CheckDraft, type Draft, type Fields } from './draft'
import './check.css'

type Props = {
  book: TaxBook
  initial: CheckDraft
  cancel: () => void
  review: (document: TaxDocument, result: TaxResult) => void
}

function Actions({ draft, change, error, cancel }: Fields & { error: string; cancel: () => void }) {
  return <section className="workspace-card workspace-stack">
    {draft.flow !== 'transfer' && hasGoods(draft) && <div className="gst-facts">
      <Choice label="Ship from" options={stateOptions} value={draft.shipFrom}
        onChange={shipFrom => change({ shipFrom })}/>
      <p>Use the actual dispatch state for the goods on this document.</p>
    </div>}
    <label className="gst-rounding">
      <input type="checkbox" checked={draft.roundRupee} onChange={e => change({ roundRupee: e.currentTarget.checked })}/>
      Round total to nearest rupee
    </label>
    {error && <p className="workspace-error" role="alert">{error}</p>}
    <div className="gst-check-actions">
      <button className="secondary" type="button" onClick={cancel}>Cancel</button>
      <button className="primary" type="submit">Explain tax</button>
    </div>
  </section>
}

function validate(book: TaxBook, draft: Draft) {
  const data = documentSchema.safeParse(input(book, draft))
  if (!data.success) throw new Error('Check the date, reference and item details. Supply all required facts.')
  return { document: data.data, result: assess(book, data.data) }
}

export function CheckEditor({ book, initial, cancel, review }: Props) {
  const [draft, set] = useState(() => startDraft(initial))
  const [error, report] = useState('')
  function change(patch: Partial<Draft>) {
    report('')
    set(previous => ({ ...previous, ...patch }))
  }
  function explain() {
    try {
      const { document, result } = validate(book, draft)
      review(document, result)
    } catch (cause) {
      report(cause instanceof Error ? cause.message : 'Check the document and try again.')
    }
  }
  const fields = { book, draft, change }
  return <form className="gst-check workspace-stack" onSubmit={event => { event.preventDefault(); explain() }}>
    <Facts {...fields}/>
    <Lines {...fields}/>
    <Actions {...fields} error={error} cancel={cancel}/>
  </form>
}
