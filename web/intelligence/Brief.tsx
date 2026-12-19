import { ArrowUpRight, ChevronDown, CircleAlert, Radar, RefreshCw } from 'lucide-react'
import { useId, useState } from 'react'
import type { Snapshot } from '../../shared/intelligence/report'
import type { Signal } from '../../shared/intelligence/signals'
import type { Page } from '../Header'
import type { Request } from '../PromptRoute'
import { businessDate, time } from '../format'
import type { Feed } from './useIntelligence'
import './brief.css'

type Navigate = { go: (page: Page, request?: Request) => void }
type Props = Navigate & { open: boolean; toggle: () => void; feed: Feed }

function problem({ data, failed }: Feed) {
  if (failed) return 'Cannot reach the counter. Refresh to reconnect.'
  if (data?.state === 'stopped') return 'Background checks are paused.'
  if (data?.state === 'failed') return 'The last check failed.'
  if (data?.stale && data.snapshot) return 'The report is out of date.'
}

function Timing({ feed, id }: { feed: Feed; id: string }) {
  const { data, refresh } = feed
  const issue = problem(feed)
  const stamp = data?.snapshot?.asOf
  const ask = data?.state === 'failed' ? 'Retry' : 'Next check'
  return <div className="brief-timing">
    <p id={id} role="status">
      {issue && <strong>{issue} </strong>}
      {stamp && <>Last report · {businessDate(stamp)} · {time(stamp)} IST</>}
      {!issue && !stamp && 'Checking production and materials…'}
      {!feed.failed && data?.state !== 'stopped' && data?.nextCheck && <> · {ask} at {time(data.nextCheck)} IST</>}
      {!issue && stamp && data?.state === 'checking' && ' · Checking now…'}
    </p>
    {issue && <button type="button" aria-label="Refresh intelligence" onClick={refresh}>
      <RefreshCw size={15}/>Refresh
    </button>}
  </div>
}

function count({ signals }: Snapshot) {
  if (!signals.length) return 'No issues flagged'
  const urgent = signals.filter(signal => signal.urgent).length
  const total = signals.length + (signals.length === 1 ? ' check' : ' checks')
  return urgent ? total + ' · ' + urgent + ' urgent' : total
}

function Summary({ feed, open, id }: Pick<Props, 'feed' | 'open'> & { id: string }) {
  const report = feed.data?.snapshot
  if (!report) return null
  if (problem(feed)) return <span id={id} className="brief-badge" data-warning>Previous report</span>
  const first = report.signals[0]
  return <>
    <span id={id} className="brief-badge" data-warning={first?.urgent}>{count(report)}</span>
    {!open && first?.urgent && <span className="brief-preview">{first.name} · {first.reason}</span>}
  </>
}

function Review({ signal, go }: Navigate & { signal: Signal }) {
  const product = signal.kind === 'product'
  const action = product ? 'Review production' : 'Review stock'
  function open() {
    if (product) go('Batches', { task: 'batch', text: 'Show production advice', adviceProductId: signal.id })
    else go('Inventory management', { task: 'inventory', text: 'Show forecast for ' + signal.id })
  }
  return <li>
    <div>
      <strong>{signal.name}</strong>
      <span className="brief-reason" data-warning={signal.urgent}>
        {signal.urgent && <><CircleAlert size={15} aria-hidden="true"/>Urgent · </>}{signal.reason}
      </span>
      <p>{signal.detail}</p>
    </div>
    <button type="button" aria-label={action + ' for ' + signal.name} onClick={open}>
      {action}<ArrowUpRight size={16} aria-hidden="true"/>
    </button>
  </li>
}

function Checks({ report, go, stale }: Navigate & { report: Snapshot; stale: boolean }) {
  const [limit, show] = useState(4)
  const { signals, products, materials } = report
  const remaining = signals.length - limit
  return <div className="brief-checks">
    <p>{stale ? 'Previous results. Open an item to verify current figures.' : 'Checked on this counter.'}
      {' '}{products} {products === 1 ? 'product' : 'products'} · {materials} {materials === 1 ? 'material' : 'materials'}
    </p>
    {!!signals.length && <ul role="list">{signals.slice(0, limit).map(signal =>
      <Review key={signal.kind + signal.id} go={go} signal={signal}/>)}</ul>}
    {remaining > 0 && <button type="button" className="secondary" aria-label="Show more checks"
      onClick={() => show(limit + 8)}>Show more checks ({remaining})</button>}
  </div>
}

export function Brief({ go, open, toggle, feed }: Props) {
  const id = useId()
  const report = feed.data?.snapshot
  const description = report ? id + '-summary ' + id + '-stamp' : id + '-stamp'
  return <section className="workspace-card intelligence-brief" aria-label="Production and materials checks">
    <h2>
      <button type="button" aria-expanded={open} aria-controls={id} aria-describedby={description}
        aria-label="Background intelligence" onClick={toggle}>
        <Radar size={21} aria-hidden="true"/>
        <span>Background intelligence</span>
        <Summary feed={feed} id={id + '-summary'} open={open}/>
        <ChevronDown size={19} aria-hidden="true"/>
      </button>
    </h2>
    <Timing feed={feed} id={id + '-stamp'}/>
    <div id={id} hidden={!open}>
      {open && report && <Checks report={report} go={go} stale={!!problem(feed)}/>}
    </div>
  </section>
}
