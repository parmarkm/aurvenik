import { useState } from 'react'
import { Check, CircleCheck, LoaderCircle } from 'lucide-react'
import { endpointSchema, type Settings } from '../../shared/settings'
import { testOllama } from '../api'
import { Switch } from './Switch'

type Props = { value: Settings['ai']; change: (next: Settings['ai']) => void }
type Result = { url: string; models?: string[]; error?: string }

function useConnection(url: string) {
  const [result, report] = useState<Result>()
  const [testing, setTesting] = useState(false)
  async function test() {
    const address = endpointSchema.safeParse(url)
    if (!address.success) return report({ url, error: address.error.issues[0].message })
    setTesting(true)
    report(undefined)
    try {
      const { models } = await testOllama(address.data)
      report({ url, models })
    } catch {
      report({ url, error: 'Couldn’t reach Ollama. Check the address and make sure Ollama is running.' })
    } finally {
      setTesting(false)
    }
  }
  return { test, testing, result: result?.url === url ? result : undefined }
}

function InstalledModels({ models, value, change }: Props & { models: string[] }) {
  return <div className="installed-models">
    <p role="status"><CircleCheck size={17}/>
      {models.length ? 'Connected. Choose an installed model.' : 'Connected. Install a local model in Ollama first.'}
    </p>
    {models.map(model =>
      <button type="button" key={model} aria-pressed={model === value.model}
        onClick={() => change({ ...value, model })}>
        {model === value.model && <Check size={16}/>}{model}
      </button>)}
  </div>
}

function Connection({ value, change }: Props) {
  const { test, testing, result } = useConnection(value.baseUrl)
  return <div className="ollama">
    <div className="server-fields">
      <label>Ollama server URL
        <input type="url" required maxLength={256} spellCheck={false} value={value.baseUrl}
          onChange={e => change({ ...value, baseUrl: e.target.value })}/>
      </label>
      <button className="secondary" type="button" onClick={test} disabled={testing}>
        {testing ? <><LoaderCircle size={17} className="animate-spin"/>Testing…</> : 'Test connection'}
      </button>
    </div>
    <p>Use localhost if Ollama runs alongside Aurvenik, or enter its private IP on your LAN.</p>
    {result?.error && <p role="alert">{result.error}</p>}
    {result?.models && <InstalledModels models={result.models} value={value} change={change}/>}
  </div>
}

export function AI({ value, change }: Props) {
  return <>
    <div><h2>AI assistant</h2><p>Ask about today’s sales and order count using a local Ollama model.</p></div>
    <Switch label="Enable AI" hint="You can always check sales directly, even with AI off."
      checked={value.enabled} toggle={() => change({ ...value, enabled: !value.enabled })}/>
    <Connection value={value} change={change}/>
    <div>
      <label>Model name
        <input spellCheck={false} value={value.model} maxLength={128} placeholder="e.g. qwen3:4b"
          onChange={e => change({ ...value, model: e.target.value })}/>
      </label>
      <p>Test the connection to see installed models, or enter the exact name.</p>
    </div>
    <p className="ai-note">Ollama interprets your question. Aurvenik calculates the figures locally and keeps sales records on this counter.</p>
  </>
}
