import { Summary } from './Entries'
import { PostingFields, postingDraft } from './PostingFields'
import { AccountFields } from './Chart'
import { PeriodFields } from './Periods'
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
    <h2>{e.review ? 'Review ' + e.view : 'New ' + e.view}</h2>
    {e.view === 'opening' && <p>Opening balances post once, on the first day of the first accounting period.</p>}
    {e.review ? <Summary change={e.review.change} entries={e.books!.entries}/> :
      e.view === 'opening' ? <PostingFields editor={e}/> :
      e.view === 'period' ? <PeriodFields editor={e}/> : <AccountFields editor={e}/>}
    {e.message && <p role="alert" className="workspace-error">{e.message}</p>}
    {e.status === 'uncertain' && <p role="alert" className="workspace-error">Save unconfirmed. Retry the original approval.</p>}
    <Actions editor={e}/>
  </form>
}

function submitDraft(e: Editor) {
  if (e.view !== 'opening') return e.preview({ kind: e.view, ...e.fields })
  const draft = postingDraft(e)
  if (draft.lines.some(l => !l.paise)) return e.report('Use positive rupee amounts with at most two decimal places.')
  e.preview(draft)
}
