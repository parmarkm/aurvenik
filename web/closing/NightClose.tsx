import { CloseEntry, SubmittedClose } from './CloseEntry'
import { EarlierSubmissions, RecountNotice } from './CloseRecords'
import { usePermission, useStaff } from '../StaffGate'
import { ShortageWorkspace } from './ShortageWorkspace'
import { ShortagePanel } from './ShortagePanel'
import { ClosePrompt } from './ClosePrompt'
import { CloseSettings } from './CloseSettings'
import { useCloseView, type CloseView } from './useCloseView'
import './closing.css'

function PeriodControls({ query, period, reload, day, setDay, history, busy }: CloseView) {
  return <fieldset disabled={busy} className="workspace-card workspace-fields close-controls">
    <label className="workspace-label">Trading period<select className="workspace-control" value={query.day ? '' : query.period}
      onChange={event => period(event.target.value === 'previous' ? 'previous' : 'current')}>
      {query.day && <option value="" disabled>Saved close</option>}
      <option value="current">Current trading day</option><option value="previous">Previous trading day</option>
    </select></label>
    <button className="secondary" onClick={reload}>Refresh</button>
    <form className="workspace-fields" onSubmit={event => { event.preventDefault(); history(day) }}>
      <label className="workspace-label">Saved close date<input className="workspace-control" type="date" required value={day} onChange={event => setDay(event.target.value)}/></label>
      <button className="secondary">Open saved close</button>
    </form>
  </fieldset>
}

function CounterClose() {
  const view = useCloseView()
  const admin = useStaff().user?.role === 'admin'
  const { query, data, error, prefs } = view
  return <main className="workspace-scroll"><div className="workspace-page workspace-stack night-close">
    <ClosePrompt {...view}/>
    <PeriodControls {...view}/>
    {query.period === 'previous' && !query.day && !data?.record && <p>Cash is for the selected trading day. Physical stock reflects the time of the count.</p>}
    {error && <p className="workspace-error" role="alert">{error}</p>}
    {!data && !error && <p role="status">Loading close…</p>}
    {data && prefs.admin && !query.day && <CloseSettings {...view}/>}
    {data && <ShortagePanel revision={view.revision} reports={data.shortages ?? []} admin={admin} request={view.shortage}
      busy={view.busy} setBusy={view.setBusy} reload={view.reload}/>}
    {data?.recount && <RecountNotice data={data}/>}
    {data?.record && !data.recount ? <SubmittedClose key={data.record.input.id} {...view} data={{ ...data, record: data.record }}/>
      : data && <CloseEntry key={data.preview.version} {...view} data={data}/>}
    {data && <EarlierSubmissions data={data}/>}
  </div></main>
}

// Never load cash, close history or signer controls in a stock-only session.
export function NightClose() {
  const { scope } = useStaff()
  const counter = usePermission('counter')
  const reviewer = usePermission('reviewStock')
  if (counter) return <CounterClose/>
  if (reviewer && scope && !scope.blocked && scope.review.length) {
    return <ShortageWorkspace key={scope.review.join(',')} locations={scope.review}/>
  }
  return <main className="workspace-page"><p role="alert">This account cannot review stock shortages.</p></main>
}
