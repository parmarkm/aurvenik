import { ReversalFields } from './Reversal'
import { Summary } from './Entries'
import { PostingFields, postingDraft } from './PostingFields'
import { AccountFields } from './Chart'
import { PeriodFields, LockFields } from './Periods'
import { home, type Editor } from './useBooks'

function Actions({ editor: e }: { editor: Editor }) {
  const locked = e.status === 'saving' || e.status === 'uncertain'
  return <div className="books-actions">
    {!locked && <button type="button" className="secondary" onClick={() => e.open(home(e.view))}>Cancel</button>}
    {e.review && !locked && <button type="button" className="secondary" onClick={e.reset}>Edit draft</button>}
    {e.status === 'stale' ?
      <button type="button" className="primary" onClick={() => { e.open('chart'); e.reload() }}>Reload books</button> :
      e.review ? <button type="button" className="primary" disabled={e.status === 'saving'} onClick={e.confirm}>
        {e.status === 'uncertain' ? 'Retry save' : locked ? 'Saving…' : 'Confirm changes'}
      </button> : <button className="primary" type="submit">Review changes</button>}
  </div>
}

export function Review({ editor: e }: { editor: Editor }) {
  return <form className="workspace-card workspace-stack" onSubmit={event => {
    event.preventDefault()
    if (e.status === 'editing' && !e.review) submitDraft(e)
  }}>
    <h2>{e.view === 'lock' ? 'Lock accounting period' :
      (e.review ? 'Review ' : 'New ') + (e.view === 'reverse' ? 'reversal' : e.view)}</h2>
    <ReviewNotice editor={e}/>
    {e.review ? <Summary change={e.review.change} entries={e.books!.entries}/> :
      e.view === 'lock' ? <LockFields editor={e}/> :
      e.view === 'reverse' ? <ReversalFields editor={e}/> :
      e.view === 'opening' || e.view === 'journal' ? <PostingFields editor={e}/> :
      e.view === 'period' ? <PeriodFields editor={e}/> : <AccountFields editor={e}/>}
    {e.message && <p role="alert" className="workspace-error">{e.message}</p>}
    {e.status === 'uncertain' && <p role="alert" className="workspace-error">Save unconfirmed. Retry the original approval.</p>}
    <Actions editor={e}/>
  </form>
}

function submitDraft(e: Editor) {
  if (e.view === 'reverse') return e.preview({ kind: e.view, ...e.fields, original: Number(e.fields.original) })
  if (e.view !== 'opening' && e.view !== 'journal') return e.preview({ kind: e.view, ...e.fields })
  const draft = postingDraft(e)
  if (draft.lines.some(l => !l.paise)) return e.report('Use positive rupee amounts with at most two decimal places.')
  e.preview(draft)
}

function ReviewNotice({ editor: e }: { editor: Editor }) {
  return <>
    {e.view === 'lock' && <p className="workspace-error">This lock is permanent. It closes the selected period and
      prevents adding earlier periods. Future corrections must use a later open period.</p>}
    {e.view === 'journal' && !e.books!.entries.some(row => ['journal', 'opening'].includes(row.change.kind)) &&
      <p className="workspace-error">Posting this first journal starts the books from zero. Enter opening balances first if needed.</p>}
    {e.view === 'opening' && <p>Opening balances post once, on the first day of the first accounting period.</p>}
  </>
}
