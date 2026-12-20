import { insightTopics, type InsightAnswer, type InsightRequest } from '../shared/insights'
import './insightReport.css'

type Props = { answer: InsightAnswer; enabled: boolean; read: (query: InsightRequest) => void }

function Priorities({ answer, enabled, read }: Props) {
  const { priorities, ranking, query } = answer
  if (!priorities) return null
  return <div className="insight-priorities">
    <strong>{ranking === 'model' ? 'Model suggestion for review order' : 'Needs attention'}</strong>
    <ol>{priorities.map(item => <li key={item}>{item}</li>)}</ol>
    {ranking === 'fallback' && <p>Model ranking unavailable. All local findings are shown.</p>}
    {enabled && ranking && ranking !== 'model' && <>
      <button className="secondary" onClick={() => read({ ...query, rank: true })}>Prioritize with AI</button>
      <small>Only the issue types and counts go to the configured model.</small>
    </>}
  </div>
}

function Details({ answer, read }: Props) {
  const { query, rows, count } = answer
  const { topic, detail, offset = 0 } = query
  if (!count) return <p>No detail rows in this report.</p>
  if (!detail) return <button className="secondary" onClick={() => read({ topic, detail: true })}>Show details</button>
  return <>
    {rows.length ? <ul>{rows.map((item, i) => <li key={offset + i}>{item}</li>)}</ul> : <p>The report changed. Refresh the summary.</p>}
    <div className="sales-prompts">
      {offset > 0 && <button onClick={() => read({ topic, detail, offset: 0 })}>First page</button>}
      <button onClick={() => read({ topic, detail: false })}>Summary</button>
      {offset + rows.length < count && <button onClick={() => read({ topic, detail, offset: offset + rows.length })}>
        More · {offset + rows.length} of {count}
      </button>}
    </div>
  </>
}

export function InsightReport(props: Props) {
  const { query, summary, source } = props.answer
  return <section className="insight-report" aria-label="Report" aria-live="polite">
    <h3>{insightTopics[query.topic].label}</h3>
    <strong>{summary}</strong>
    <small>{source}</small>
    <Priorities {...props}/>
    <Details {...props}/>
  </section>
}
