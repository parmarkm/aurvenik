import { useRef, useState } from 'react'
import type { PayableBook, PayableEntry } from '../../shared/payables'
import { ApiError, request } from '../request'
import { JournalReview } from './Journal'
import { actions, type Guards } from './navigation'
import type { Proposal } from './proposal'

export const endpoint = '/api/company/payables'
type Phase = 'ready' | 'saving' | 'retry' | 'stale' | 'invalid'
type Finish = { book: PayableBook; proposal: Proposal; guards: Guards; saved: (entry: PayableEntry) => void }
type Review = Finish & { cancel: () => void; edit: () => void; reload: () => void }

function useConfirmation({ proposal, guards, saved }: Finish) {
  const lock = useRef(false)
  const [phase, set] = useState<Phase>('ready')
  const [error, fail] = useState('')
  async function confirm() {
    if (lock.current) return
    lock.current = true
    set('saving')
    fail('')
    guards.block(true)
    try {
      const entry = await request<PayableEntry>(endpoint, proposal.input, 'PUT')
      guards.block(false)
      saved(entry)
    } catch (cause) {
      const rejected = cause instanceof ApiError && cause.status < 500
      guards.block(!rejected)
      set(!rejected ? 'retry' : cause.status === 409 ? 'stale' : 'invalid')
      fail(rejected ? cause.message : 'Save unconfirmed. Retry the exact approval to recover the result.')
      lock.current = false
    }
  }
  return { error, phase, confirm }
}

export function Confirm(props: Review) {
  const { book, proposal: { input, effect } } = props
  const { phase, error, confirm } = useConfirmation(props)
  const locked = phase === 'saving' || phase === 'retry'
  const first = effect.journal && !book.books.entries.some(row => 'lines' in row.change)
  return <section className="workspace-card workspace-stack">
    <h2>Review · {actions[input.change.action]}</h2>
    {first && <p className="workspace-error">Posting the first journal starts the books from zero.
      Record any opening balances first.</p>}
    <JournalReview book={book} change={input.change} effect={effect}/>
    <p>Confirm this practice record. No bank transfer or GST filing is sent.</p>
    {error && <p className="workspace-error" role="alert">{error}</p>}
    <div className="books-actions">
      {!locked && <button className="secondary" onClick={props.cancel}>Cancel</button>}
      {!locked && <button className="secondary" onClick={props.edit}>Edit draft</button>}
      {phase === 'stale' ? <button className="primary" onClick={props.reload}>Reload payables</button> :
        <button className="primary" onClick={confirm} disabled={phase === 'saving' || phase === 'invalid'}>
          {phase === 'saving' ? 'Saving…' : phase === 'retry' ? 'Retry save' : 'Confirm changes'}
        </button>}
    </div>
  </section>
}
