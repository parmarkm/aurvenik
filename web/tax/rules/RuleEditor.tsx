import { useState, type FormEvent } from 'react'
import type { RuleDraft, TaxBook } from '../../../shared/tax'
import { initialFields, reviewedRule, type Draft, type Editor } from './draft'
import { EvidenceFields, ScopeFields, RateFields } from './RuleFields'

type Props = {
  book: TaxBook
  initial: Partial<RuleDraft>
  cancel: () => void
  review: (rule: RuleDraft) => void
}

function RegistrationNote({ book, id }: { book: TaxBook; id?: string }) {
  if (!id) return <p>Both dates must fall within a single registration period at the selected site.</p>
  const periods = book.registrations.filter(row => row.siteId === id && row.status === 'registered')
  if (!periods.length) return <p className="workspace-error">Record this site’s GST registration in Settings first.</p>
  return <p>Choose one registered period · {periods.map(p => p.from + ' to ' + p.through).join(' · ')}</p>
}

function PeriodFields({ book, fields: f, patch }: Editor & { book: TaxBook }) {
  const prior = book.rules.find(row => row.id === f.replaces)
  return <>
    <RegistrationNote book={book} id={f.siteId}/>
    <div className="gst-rule-grid">
      <label className="workspace-label">Effective from
        <input className="workspace-control" required type="date" value={f.from ?? ''}
          min={prior?.rule.from} max={prior?.rule.through} onChange={e => patch({ from: e.target.value })}/>
      </label>
      <label className="workspace-label">Effective through
        <input className="workspace-control" required type="date" value={f.through ?? ''} readOnly={!!prior}
          min={f.from || undefined} onChange={e => patch({ through: e.target.value })}/>
      </label>
    </div>
  </>
}

function useRule({ book, initial, review }: Props) {
  const [fields, set] = useState(() => initialFields(initial))
  const [error, warn] = useState('')
  function patch(change: Partial<Draft>) {
    warn('')
    set(previous => ({ ...previous, ...change }))
  }
  function submit(event: FormEvent) {
    event.preventDefault()
    try {
      review(reviewedRule(book, fields))
    } catch (err) {
      warn(err instanceof Error ? err.message : 'Check the rule and its evidence.')
    }
  }
  return { editor: { fields, patch }, error, submit }
}

export function RuleEditor(props: Props) {
  const { editor, error, submit } = useRule(props)
  const { book, cancel } = props
  const prior = book.rules.find(row => row.id === editor.fields.replaces)
  return <form className="workspace-card workspace-stack gst-rule" onSubmit={submit}>
    <h2>{prior ? 'Replace rule #' + prior.revision : 'Add GST rule'}</h2>
    {prior ? <p>The replacement applies from the date you choose. Existing checks keep their original evidence.</p>
      : <p>Use the exact item reference you’ll enter when checking a transaction.</p>}
    {!book.sites.length && <p className="workspace-error">Record an operating site in Settings first.</p>}
    <ScopeFields book={book} {...editor}/>
    <h3>Effective dates</h3>
    <PeriodFields book={book} {...editor}/>
    <h3>Tax treatment</h3>
    <RateFields {...editor}/>
    <h3>Review evidence</h3>
    <p>Record the source, applicable conditions and a worked example checked by the reviewer.</p>
    <EvidenceFields {...editor}/>
    {error && <p role="alert" className="workspace-error">{error}</p>}
    <div className="books-actions">
      <button type="button" className="secondary" onClick={cancel}>Cancel</button>
      <button type="submit" className="primary" disabled={!book.sites.length}>Review rule</button>
    </div>
  </form>
}
