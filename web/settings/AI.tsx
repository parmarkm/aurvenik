import { useState } from 'react'
import { usePromptRoute } from '../PromptRoute'
import { CheckCircle2, LoaderCircle, LockKeyhole, Server } from 'lucide-react'
import { splitPastedPort } from './address'
import { useApiSetup, type Props, type Setup } from './useApiSetup'
import { Switch } from './Switch'
import './ai.css'

function AddressFields({ setup }: { setup: Setup }) {
  const { fields, edit } = setup
  return <div className="api-address">
    <label>API URL
      <input value={fields.url} inputMode="url" autoComplete="off" spellCheck={false}
        placeholder="http://127.0.0.1" maxLength={256}
        onChange={e => edit({ ...fields, url: e.target.value })}
        onBlur={() => {
          const next = splitPastedPort(fields)
          if (next.url !== fields.url || next.port !== fields.port) edit(next)
        }}/>
    </label>
    <label>Port
      <input value={fields.port} inputMode="numeric" placeholder="4000" maxLength={6}
        onChange={e => edit({ ...fields, port: e.target.value })}/>
    </label>
  </div>
}

function KeyField({ setup }: { setup: Setup }) {
  return <div>
    <label>API key
      <input type="password" autoComplete="new-password" maxLength={4096} value={setup.key}
        placeholder="Enter the key for this server"
        onChange={e => setup.edit(setup.fields, e.target.value)}/>
    </label>
    <p>This server requires a key. Saving verifies it with a sample question and stores it on the counter.</p>
  </div>
}

function Model({ setup, value }: { setup: Setup; value: Props['value'] }) {
  const { state, test } = setup
  const route = value.catalog === 'tags' ? '/api/chat' : '/v1/chat/completions'
  return <div className="api-result">
    <div className="api-summary">
      <div><span>Selected model</span><strong>{value.model}</strong></div>
      <button type="button" className="secondary" onClick={test} disabled={!!state.busy}>
        {state.busy === 'model' && <LoaderCircle size={16} className="animate-spin"/>}Test model
      </button>
    </div>
    <div className="api-details">
      <span><Server size={15}/>POST {route}</span>
      {state.limit && <span>{state.limit.toLocaleString('en-IN')} input tokens</span>}
      {value.requiresKey && <span><LockKeyhole size={15}/>{state.passed ? 'API key verified' : 'API key supplied'}</span>}
    </div>
    <p role="status"><CheckCircle2 size={16}/>
      {state.passed ? 'Model passed the sample sales question.' : 'Connected. Test with a sample question.'}
    </p>
  </div>
}

function ConnectionHint() {
  const [requested, mark] = useState(false)
  usePromptRoute({ task: 'ai', submit: () => mark(true) })
  return requested ? <p role="status">Check the connection and make changes here. Keep API keys in the key field.</p> : null
}

export function AI(props: Props) {
  const setup = useApiSetup(props)
  const { value } = props
  const { state, connect } = setup
  return <>
    <div><h2>API configuration</h2>
      <p>Enter the API address on this computer or your local network. We’ll check for a default model.</p>
    </div>
    <ConnectionHint/>
    <AddressFields setup={setup}/>
    {state.needsKey && <KeyField setup={setup}/>}
    <div className="api-check">
      <button type="button" className="secondary" disabled={!!state.busy} onClick={connect}>
        {state.busy === 'connection' && <LoaderCircle size={16} className="animate-spin"/>}Test connection
      </button>
      {state.error && <p role="alert">{state.error}</p>}
    </div>
    {state.connected && <Model setup={setup} value={value}/>}
    {!state.connected && value.model && !state.error && <p>Saved model · <b>{value.model}</b></p>}
    <Switch label="Enable AI" checked={value.enabled} toggle={setup.toggle}
      hint={value.model ? 'You can always check sales directly.' : 'Test the connection to select the default model.'}
      disabled={!!state.busy || (!value.model && !value.enabled)}/>
  </>
}
