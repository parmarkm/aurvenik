import { useEffect, useState, type FormEvent } from 'react'
import { receiptNumber, type ReturnAction, type ReturnSummary, type ReturnView } from '../../shared/returns'
import { businessDate, receiptNumber as code } from '../format'
import { request } from '../request'
import { inr } from '../rupee'
import { PrivateView } from '../StaffGate'
import { message, path, recover } from './api'
import { ReturnSteps } from './ReturnSteps'
import './returns.css'

type Lookup = (receipt?: number) => void
type Props = { action: ReturnAction; receipt?: number; lookup: Lookup; close: () => void }

function Search({ receipt, lookup }: Pick<Props, 'receipt' | 'lookup'>) {
  const [error, warn] = useState('')
  function check(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const raw = String(new FormData(event.currentTarget).get('number')).trim()
    const result = receiptNumber.safeParse(Number(raw.replace(/^#/, '')))
    if (!result.success || !/^#?\d+$/.test(raw)) return warn('Enter the complete receipt number.')
    lookup(result.data)
  }
  return <form className="workspace-card workspace-fields" onSubmit={check}>
    <label className="workspace-label grow">Receipt number
      <input className="workspace-control" name="number" inputMode="numeric" placeholder="e.g. 0001"
        required defaultValue={receipt} onChange={() => warn('')}/>
    </label>
    <button className="primary">Check receipt</button>
    {receipt && <button className="secondary" type="button" onClick={() => lookup()}>Pending refunds</button>}
    {error && <p className="workspace-error w-full" role="alert">{error}</p>}
  </form>
}

function Queue({ rows, lookup }: { rows: ReturnSummary[]; lookup: Lookup }) {
  return <section className="workspace-card workspace-stack">
    <div className="flex items-center justify-between gap-3 flex-wrap">
      <h2>Awaiting payout</h2>
      <button className="secondary" onClick={() => lookup()}>Refresh list</button>
    </div>
    {!rows.length && <p role="status">No approved refunds awaiting payout at this outlet.</p>}
    {rows.map(row => <button className="return-row" key={row.receipt} onClick={() => lookup(row.receipt)}>
      <span>Receipt {code(row.receipt)}<small>{row.invoice} · Approved {businessDate(row.approvedAt)}</small></span>
      <strong>{inr(row.total)}</strong>
    </button>)}
  </section>
}

type Feed = { rows?: ReturnSummary[]; view?: ReturnView; error?: string }

function useFeed(number?: number) {
  const [feed, show] = useState<Feed>({})
  useEffect(() => {
    let active = true
    const read = number
      ? request<ReturnView>(path + '/' + number).then(view => ({ view }))
      : request<ReturnSummary[]>(path).then(rows => ({ rows }))
    read.then(data => { if (active) show(data) })
      .catch(cause => { if (active) show({ error: message(cause) }) })
    return () => { active = false }
  }, [number])
  return feed
}

export function Workspace({ action, receipt, lookup, close }: Props) {
  const [{ pending, error }] = useState(recover)
  const number = pending?.request.receipt ?? receipt
  const feed = useFeed(number)
  return <main className="workspace-scroll">
    <PrivateView/>
    <section className="workspace-page workspace-stack sale-returns">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <h1>Sale returns</h1>
        <button className="secondary" onClick={close}>Back to sales</button>
      </div>
      {pending ? <p className="workspace-error" role="alert">Confirmation interrupted for {code(pending.request.receipt)}.
        Check the latest status with the Owner. Do not pay again.</p> :
        <><p>{!receipt && action === 'approve' ? 'Enter the exact receipt to review its reversal.' :
          'Check a billed retail sale from any day. Use practice payments only.'}</p>
          <Search receipt={receipt} lookup={lookup}/></>}
      {error && <p role="alert" className="workspace-error">{error}</p>}
      {feed.error ? <p role="alert" className="workspace-error">{feed.error}</p> : feed.rows ? <Queue rows={feed.rows} lookup={lookup}/> :
        feed.view ? <ReturnSteps action={action} view={feed.view} refresh={() => lookup(number)} pending={pending} blocked={!!error}/> :
          <p role="status">Checking sale returns…</p>}
      {pending && feed.error && <button className="secondary" onClick={() => lookup(number)}>Check again</button>}
    </section>
  </main>
}
