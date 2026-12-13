import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Question } from './Question'
import { AISettingsButton } from './AISettingsButton'
import { usePermission, useStaff } from './StaffGate'
import { staffPage } from './Header'
import { productSales, requestedRanking, type SalesAnswer } from '../shared/productSales'
import type { AssistantAnswer } from '../shared/tasks'
import { destination, type Request } from './PromptRoute'
import { Modal, type Close } from './Modal'
import { ApiError, ask, status, today } from './api'
import { money } from './format'
import { Receipt } from './Payment'
import { ProductSales } from './ProductSales'

function useActive() {
  const active = useRef(true)
  useLayoutEffect(() => {
    active.current = true
    return () => { active.current = false }
  }, [])
  return active
}

function useLookup(launch: Props['launch']) {
  const role = useStaff().user?.role
  const active = useActive()
  const [result, setResult] = useState<SalesAnswer>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const lookup = async (operation: () => Promise<AssistantAnswer>, text = '') => {
    setResult(undefined)
    setBusy(true)
    setError('')
    try {
      const answer = await operation()
      if (!active.current) return
      if ('task' in answer && !staffPage(role, destination[answer.task])) {
        return setError('Your staff account does not have access to this workspace.')
      }
      if ('task' in answer) launch({ task: answer.task, text })
      else setResult({ ...answer, ranking: requestedRanking(text) })
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not reach the local server.')
    } finally { setBusy(false) }
  }
  return {busy, error, result, lookup}
}

type Props = {close: Close; openSettings: () => void; launch: (request: Request) => void}
type QueryProps = Pick<ReturnType<typeof useLookup>, 'busy' | 'lookup'>

function AssistantActions({ close, openSettings, busy, lookup, configured }: Omit<Props, 'launch'> & QueryProps & { configured?: boolean }) {
  const admin = usePermission('admin')
  const counter = usePermission('counter')
  return <>
    {counter && <button className="secondary" onClick={() => lookup(() => today().then(productSales))} disabled={busy}>
      View today’s sales directly
    </button>}
    {(admin || configured === false) && <AISettingsButton compact open={() => { close(); openSettings() }}/>}
  </>
}

function Answer({ result }: { result: SalesAnswer }) {
  return <>
    <div className="answer" role="status">Today’s sales
      <strong>{money(result.total)}</strong>{result.count} {result.count === 1 ? 'order' : 'orders'} · {result.day}
    </div>
    {result.products && <ProductSales products={result.products} ranking={result.ranking}/>}
  </>
}

export function Assistant({ close, openSettings, launch }: Props) {
  const counter = usePermission('counter')
  const [configured, configure] = useState<boolean>()
  const {busy, error, result, lookup} = useLookup(launch)
  useEffect(() => { status().then(s => configure(s.assistant)).catch(() => configure(false)) }, [])

  if (result?.receipt) return <Receipt sale={result.receipt} close={close} invoice={result.invoice}/>
  return <Modal title="Ask Aurvenik" close={close}>
    {configured === undefined && <p>Checking assistant…</p>}
    {configured === false && <p>Local AI is off or isn’t configured.{counter && ' You can still look up sales directly.'}</p>}
    {configured && <p>Ask one thing at a time. Review changes before saving.</p>}
    {configured && <Question busy={busy} answered={!!result} ask={text => lookup(() => ask(text), text)}/>}
    {error && <p role="alert">{error}</p>}
    {busy && <p role="status">Checking…</p>}
    {result && <Answer result={result}/>}
    <AssistantActions configured={configured} close={close} openSettings={openSettings} busy={busy} lookup={lookup}/>
  </Modal>
}
