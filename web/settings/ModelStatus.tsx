import { CheckCircle2, Info, LoaderCircle, LockKeyhole, Server } from 'lucide-react'
import type { Props, Setup } from './useApiSetup'

type State = Setup['state']
type Summary = { value: Props['value']; state: State; test: Setup['test'] }

function guidance(state: State) {
  if (state.busy === 'connection') return 'Checking the server’s model list…'
  if (state.busy === 'model') return 'Waiting for the language model to classify the sample question…'
  if (state.passed) return 'Model passed the sample sales question. No sales records were read.'
  if (state.error) return state.connected ? 'Model test failed. Check the server and retry.' : 'Connection check failed.'
  if (!state.connected) return 'Use Test connection, then Test model to check the saved configuration.'
  return 'Default model found. Choose Test model to ask “What are today’s sales?” without reading your sales records.'
}

function ModelCheck({ state }: { state: State }) {
  const Icon = state.passed ? CheckCircle2 : Info
  return <p role="status"><Icon size={16}/>{guidance(state)}</p>
}

export function ModelStatus({ value, state, test }: Summary) {
  const native = !value.catalog || value.catalog === 'tags'
  const label = state.connected ? 'Server default' : 'Configured model'
  const route = native ? '/api/chat' : '/v1/chat/completions'
  return <section className="api-result" aria-label="Language model" data-passed={!!state.passed}>
    <div className="api-summary">
      <div><span>{label}</span><strong>{value.model}</strong></div>
      {state.connected && <button type="button" className="secondary" onClick={test} disabled={!!state.busy}>
        {state.busy === 'model' && <LoaderCircle size={16} className="animate-spin"/>}Test model
      </button>}
    </div>
    <div className="api-details">
      <span><Server size={15}/>POST {route}</span>
      {state.limit && <span>{state.limit.toLocaleString('en-IN')} input tokens</span>}
      {value.requiresKey && <span><LockKeyhole size={15}/>{state.passed ? 'API key verified' : 'API key required'}</span>}
    </div>
    <ModelCheck state={state}/>
  </section>
}

export function ModelScope() {
  return <div className="model-scope">
    <div><h3>Language model (LLM)</h3>
      <p>Interprets orders and sales questions, suggests ingredients and drafts batch plans for review.</p>
    </div>
    <div><h3>On this counter</h3>
      <p>Aurvenik handles shortcuts, checks quantities and calculates stock, shortages and sales totals.</p>
    </div>
  </div>
}
