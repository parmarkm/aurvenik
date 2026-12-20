import { originalPosting, payablePosting, reversedBy } from '../../shared/books/reverse'
import type { Editor } from './useBooks'

export function ReversalFields({ editor: e }: { editor: Editor }) {
  const entries = e.books!.entries
  const original = Number(e.fields.original)
  const target = originalPosting(entries, original)
  if (!target || reversedBy(entries, original)) {
    return <p role="alert" className="workspace-error">Choose an unreversed opening or journal from Entries.</p>
  }
  if (payablePosting(target)) {
    return <p role="alert" className="workspace-error">Review this supplier adjustment in Payables.</p>
  }
  return <>
    <p>Reverse entry #{original} · {target.date} · {target.narration}</p>
    <div className="workspace-fields">
      <label className="workspace-label">Reversal date
        <input type="date" className="workspace-control" required value={e.fields.date ?? ''}
          onChange={event => e.edit({ ...e.fields, date: event.target.value })}/>
      </label>
      <label className="workspace-label">Reason
        <input className="workspace-control" required maxLength={250} value={e.fields.reason ?? ''}
          onChange={event => e.edit({ ...e.fields, reason: event.target.value })}/>
      </label>
    </div>
  </>
}
