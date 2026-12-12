import { useEffect, useState } from 'react'
import { ArrowUp, Settings, Sparkles } from 'lucide-react'
import type { DailyTotal } from '../shared/contracts'
import { Modal, type Close } from './Modal'
import { ApiError, ask, status, today } from './api'
import { money } from './format'

function useLookup() {
  const [result, setResult] = useState<DailyTotal>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const lookup = async (operation: () => Promise<DailyTotal>) => {
    setResult(undefined)
    setBusy(true)
    setError('')
    try { setResult(await operation()) }
    catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not reach the local server.')
    } finally { setBusy(false) }
  }
  return {busy, error, result, lookup}
}

type Props = {close: Close; openSettings: () => void}

type ActionProps = Props & Pick<ReturnType<typeof useLookup>, 'busy' | 'lookup'>

function AssistantActions({ close, openSettings, busy, lookup }: ActionProps) {
  return <>
    <button className="secondary" onClick={() => lookup(today)} disabled={busy}>View today’s sales directly</button>
    <button className="assistant-settings" onClick={() => { close(); openSettings() }}>
      <Settings size={17}/>AI settings
    </button>
  </>
}

export function Assistant({ close, openSettings }: Props) {
  const [configured, configure] = useState<boolean>()
  const [prompt, setPrompt] = useState('What are today’s sales?')
  const {busy, error, result, lookup} = useLookup()
  useEffect(() => { status().then(s => configure(s.assistant)).catch(() => configure(false)) }, [])

  return <Modal title="Ask Aurvenik" close={close}>
    {configured === undefined && <p>Checking assistant…</p>}
    {configured === false && <p>Local AI is off or isn’t configured. You can still look up sales directly.</p>}
    {configured && <form className="question" onSubmit={e => {
      e.preventDefault()
      if (!busy && prompt.trim()) lookup(() => ask(prompt))
    }}>
      <Sparkles size={20}/>
      <input aria-label="Ask about today's sales" maxLength={500} value={prompt}
        onChange={e => setPrompt(e.target.value)}/>
      <button aria-label="Ask" disabled={busy || !prompt.trim()}><ArrowUp size={20}/></button>
    </form>}
    {error && <p role="alert">{error}</p>}
    {busy && <p role="status">Checking…</p>}
    {result && <div className="answer" role="status">Today’s sales
      <strong>{money(result.total)}</strong>{result.count} {result.count === 1 ? 'order' : 'orders'} · {result.day}</div>}
    <AssistantActions close={close} openSettings={openSettings} busy={busy} lookup={lookup}/>
  </Modal>
}
