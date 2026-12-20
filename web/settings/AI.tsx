import { useState } from 'react'
import type { ConnectionAction } from '../../shared/connectionPrompt'
import { ConnectionRequest } from './ConnectionRequest'
import { WorkflowChecks } from './WorkflowChecks'
import { LoaderCircle } from 'lucide-react'
import { splitPastedPort } from './address'
import { useApiSetup, type Props, type Setup } from './useApiSetup'
import { ModelScope, ModelStatus } from './ModelStatus'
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

function ConnectionCheck({ setup }: { setup: Setup }) {
  const { state, connect } = setup
  return <div className="api-check">
    <button type="button" className="secondary" disabled={!!state.busy} onClick={connect}>
      {state.busy === 'connection' && <LoaderCircle size={16} className="animate-spin"/>}Test connection
    </button>
    {state.error && <p role="alert">{state.error}</p>}
  </div>
}

export function AI(props: Props & { checks?: boolean }) {
  const [request, prepare] = useState<{ action: ConnectionAction }>()
  const setup = useApiSetup(props)
  const { value } = props
  const { state } = setup
  return <>
    <div><h2>API configuration</h2>
      <p>Enter a local or LAN address for an OpenAI-compatible or native chat API. Test connection looks for the server’s default model and asks for a key if needed.</p>
    </div>
    <ConnectionRequest value={value} setup={setup} request={request} prepare={prepare} checks={!!props.checks}/>
    <AddressFields setup={setup}/>
    {state.needsKey && <KeyField setup={setup}/>}
    <ConnectionCheck setup={setup}/>
    {value.model && <ModelStatus state={state} value={value} test={setup.test}/>}
    <Switch label="Enable AI" checked={value.enabled} toggle={setup.toggle}
      hint={value.model ? 'Manual checkout, recipes and production work even when the model is offline.' : 'Test the connection to select the default model.'}
      disabled={!!state.busy || (!value.model && !value.enabled)}/>
    <ModelScope/>
    {props.checks && <WorkflowChecks request={request?.action === 'workflows' ? request : undefined}/>}
  </>
}
