import { useEffect, useState } from 'react'
import { ArrowUp, Settings, Sparkles } from 'lucide-react'
import { productSales, requestedRanking, type SalesAnswer } from '../shared/productSales'
import { Modal, type Close } from './Modal'
import { ApiError, ask, status, today } from './api'
import { money } from './format'
import { Receipt } from './Payment'
import { ProductSales } from './ProductSales'

function useLookup() {
  const [result, setResult] = useState<SalesAnswer>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const lookup = async (operation: () => Promise<SalesAnswer>) => {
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
type QueryProps = Pick<ReturnType<typeof useLookup>, 'busy' | 'lookup'>

function AssistantActions({ close, openSettings, busy, lookup }: Props & QueryProps) {
  return <>
    <button className="secondary" onClick={() => lookup(() => today().then(productSales))} disabled={busy}>
      View today’s sales directly
    </button>
    <button className="assistant-settings" onClick={() => { close(); openSettings() }}>
      <Settings size={17}/>AI settings
    </button>
  </>
}

function Question({ busy, lookup }: QueryProps) {
  const total = 'What are today’s sales?'
  const products = 'Show today’s sales by product'
  const [prompt, setPrompt] = useState(total)
  function submit(text: string) {
    if (busy || !text.trim()) return
    setPrompt(text)
    lookup(async () => ({ ...await ask(text), ranking: requestedRanking(text) }))
  }
  return <form onSubmit={e => { e.preventDefault(); submit(prompt) }}>
    <div className="question">
      <Sparkles size={20}/>
      <input aria-label="Ask about today's sales" maxLength={500} value={prompt}
        onChange={e => setPrompt(e.target.value)}/>
      <button aria-label="Ask" disabled={busy || !prompt.trim()}><ArrowUp size={20}/></button>
    </div>
    <div className="sales-prompts">
      <button type="button" disabled={busy} onClick={() => submit(total)}>Total sales</button>
      <button type="button" disabled={busy} onClick={() => submit(products)}>Sales by product</button>
      <button type="button" disabled={busy} onClick={() => submit('Show the latest receipt')}>Last receipt</button>
    </div>
  </form>
}

function Answer({ result }: { result: SalesAnswer }) {
  return <>
    <div className="answer" role="status">Today’s sales
      <strong>{money(result.total)}</strong>{result.count} {result.count === 1 ? 'order' : 'orders'} · {result.day}
    </div>
    {result.products && <ProductSales products={result.products} ranking={result.ranking}/>}
  </>
}

export function Assistant({ close, openSettings }: Props) {
  const [configured, configure] = useState<boolean>()
  const {busy, error, result, lookup} = useLookup()
  useEffect(() => { status().then(s => configure(s.assistant)).catch(() => configure(false)) }, [])

  if (result?.receipt) return <Receipt sale={result.receipt} close={close}/>
  return <Modal title="Ask Aurvenik" close={close}>
    {configured === undefined && <p>Checking assistant…</p>}
    {configured === false && <p>Local AI is off or isn’t configured. You can still look up sales directly.</p>}
    {configured && <Question busy={busy} lookup={lookup}/>}
    {error && <p role="alert">{error}</p>}
    {busy && <p role="status">Checking…</p>}
    {result && <Answer result={result}/>}
    <AssistantActions close={close} openSettings={openSettings} busy={busy} lookup={lookup}/>
  </Modal>
}
