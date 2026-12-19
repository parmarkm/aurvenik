import { useState } from 'react'
import { LoaderCircle, Sparkles } from 'lucide-react'
import { reason } from '../../../shared/advice/reason'
import type { AdviceBook, AdviceReview, AdviceRow, Finding, Scenario } from '../../../shared/advice/types'
import { reviewAdvice } from '../../api/advice'
import { ApiError } from '../../request'

type Context = { row: AdviceRow; book: AdviceBook; scenario?: Scenario; rejectStale: () => void }
type Props = Context & { enabled: boolean; blocked: boolean }

function useReview({ row, book, scenario, rejectStale }: Context) {
  const [review, setReview] = useState<AdviceReview>()
  const [asking, wait] = useState(false)
  const [error, warn] = useState('')
  async function ask() {
    wait(true)
    warn('')
    try { setReview(await reviewAdvice(book, row, scenario)) }
    catch (err) {
      if (err instanceof ApiError && err.status === 409) rejectStale()
      warn(err instanceof ApiError ? err.message : 'AI unavailable. The local checks are still available.')
    } finally { wait(false) }
  }
  return { review, asking, error, ask }
}

function Findings({ row, items }: { row: AdviceRow; items: Finding[] }) {
  return <ol>{items.map(item => <li key={item}>{reason(row, item)}</li>)}</ol>
}

export function Priorities(props: Props) {
  const { row, enabled, blocked } = props
  const { review, ask, asking, error } = useReview(props)
  if (!row.findings.length) return null
  const priorities = review?.priorities ?? row.findings.slice(0, 2)
  const others = row.findings.filter(id => !priorities.includes(id))
  return <section className="advice-checks">
    <div className="advice-title">
      <h4>{review ? 'AI priorities' : 'Local checks'}</h4>
      {enabled && !review && <button className="secondary" disabled={blocked || asking} onClick={ask}>
        {asking ? <LoaderCircle size={16} className="animate-spin"/> : <Sparkles size={16}/>}
        {asking ? 'Reviewing…' : 'Ask AI to prioritise'}
      </button>}
    </div>
    {error && <p role="alert" className="workspace-error">{error}</p>}
    <Findings row={row} items={priorities}/>
    {!!others.length && <details>
      <summary className="workspace-disclosure">More checks ({others.length})</summary>
      <Findings row={row} items={others}/>
    </details>}
    {enabled && !review && <p>AI ranks these checks using summary figures. Names and prices stay on this counter.</p>}
  </section>
}
