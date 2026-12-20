import { useCallback, useState } from 'react'
import { RefreshCw, Sparkles } from 'lucide-react'
import { closingPrompt, shortageReportPrompt } from '../../shared/closingPrompt'
import type { ShortageLocation } from '../../shared/shortages'
import { Prompt } from '../Prompt'
import { useComposer } from '../PromptRoute'
import { useLiveUpdates } from '../useLiveUpdates'
import { ShortagePanel, type ShortageRequest } from './ShortagePanel'

type Props = { locations: ShortageLocation[] }
type Controls = { busy: boolean; issue: (request: ShortageRequest) => void }

function Composer({ busy, issue }: Controls) {
  const [text, change] = useState('')
  const [warning, warn] = useState('')
  function submit(value: string) {
    if (busy) return warn('Wait for the current change to finish.')
    warn('')
    const report = shortageReportPrompt(value)
    if (report) return issue({ action: 'shortages', number: report.number })
    const command = closingPrompt(value)
    if (command?.action === 'shortage') return issue(command)
    warn('Choose a shortage number or review stock shortages.')
  }
  return <div className="order-ai">
    <Prompt task="closing" label="Shortage instructions" placeholder="Review shortage 12"
      value={text} busy={busy} change={change} submit={submit} action="Review request"/>
    <p aria-live="polite">{warning || 'Try “Review shortage 12” or “Mark shortage #12 as found”. Review before confirming.'}</p>
  </div>
}

function useReports() {
  const [request, issue] = useState<ShortageRequest>()
  const [revision, bump] = useState(0)
  const [busy, setBusy] = useState(false)
  const reload = useCallback(() => bump(value => value + 1), [])
  useLiveUpdates(reload)
  return { request, issue, revision, busy, setBusy, reload }
}

export function ShortageWorkspace({ locations }: Props) {
  const [visible, show] = useComposer('closing')
  const { issue, ...controls } = useReports()
  const scope = locations.map(location => location === 'bakery' ? 'Bakery' : 'Outlet').join(' · ')
  return <main className="workspace-scroll"><div className="workspace-page workspace-stack night-close">
    <header className="close-heading">
      <div><h1>Shortage review</h1><p>Assigned locations · {scope}</p></div>
      <div className="workspace-fields">
        <button className="secondary" disabled={controls.busy} onClick={controls.reload}><RefreshCw size={16}/>Refresh</button>
        <button className="order-toggle" aria-expanded={visible} onClick={() => show(!visible)}>
          <Sparkles size={17}/>Shortage prompt
        </button>
      </div>
    </header>
    {visible && <Composer busy={controls.busy} issue={issue}/>}
    <ShortagePanel {...controls} locations={locations} reports={[]} admin={false}/>
  </div></main>
}
