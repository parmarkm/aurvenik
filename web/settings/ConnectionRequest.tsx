import { useState } from 'react'
import { Sparkles } from 'lucide-react'
import { connectionPrompt, type ConnectionAction } from '../../shared/connectionPrompt'
import { useComposer, usePromptRoute } from '../PromptRoute'
import type { Props, Setup } from './useApiSetup'

type Request = { action: ConnectionAction }
type ReviewProps = Pick<Props, 'value'> & { setup: Setup; checks: boolean; request?: Request }

function EnableReview({ setup, value, enabled }: ReviewProps & { enabled: boolean }) {
  if (enabled === value.enabled) return <p role="status">AI is already {enabled ? 'enabled' : 'disabled'} in this draft.</p>
  if (!value.model) return <p role="status">Test the connection to select a model before changing AI access.</p>
  return <div className="api-check">
    <p role="status">Review the switch, then save changes to update AI access.</p>
    <button type="button" disabled={!!setup.state.busy} className="secondary" onClick={setup.toggle}>
      {enabled ? 'Enable AI in draft' : 'Disable AI in draft'}
    </button>
  </div>
}

function Review(props: ReviewProps) {
  const { request, setup, checks } = props
  if (!request) return null
  const { action } = request
  if (action === 'enable' || action === 'disable') return <EnableReview {...props} enabled={action === 'enable'}/>
  if (action === 'workflows') return <p role="status">{checks ? 'Choose a sample below or run all checks.' :
    'Enable AI and save your settings to check workflows.'}</p>
  if (action === 'open') return <p role="status">Check the connection here. Enter API keys only in the key field.</p>
  const test = action === 'model' && setup.state.connected
  return <div className="api-check">
    <p role="status">{test ? 'Send a sample question to the selected model?' :
      'Check the address below before contacting the server.'}</p>
    <button type="button" disabled={!!setup.state.busy} className="secondary" onClick={test ? setup.test : setup.connect}>
      {test ? 'Run model test' : 'Check connection now'}
    </button>
  </div>
}

export function ConnectionRequest({ prepare, ...props }: ReviewProps & { prepare: (request?: Request) => void }) {
  const [visible, show] = useComposer('ai')
  const [text, change] = useState('')
  const [failed, warn] = useState(false)
  function submit(input: string) {
    show(true)
    const action = connectionPrompt(input)
    change('')
    warn(!action)
    prepare(action ? { action } : undefined)
  }
  usePromptRoute({ task: 'ai', submit })
  return <>
    <button type="button" className="order-toggle" aria-expanded={visible} onClick={() => show(!visible)}>
      <Sparkles size={17}/>Settings prompt
    </button>
    {visible && <div className="api-check">
      <Instructions text={text} change={change} submit={() => submit(text)}/>
      {failed && <p role="alert">Try “Test AI connection”. Keep addresses and keys in the fields below.</p>}
      <Review {...props}/>
    </div>}
  </>
}

// This composer is inside the Settings form. Enter must never submit the surrounding form.
function Instructions({ text, change, submit }: { text: string; change: (text: string) => void; submit: () => void }) {
  return <>
    <label>AI settings instructions
      <input maxLength={100} value={text} autoComplete="off" spellCheck={false}
        onChange={e => change(e.target.value)} placeholder="Test AI connection"
        onKeyDown={event => {
          if (event.key !== 'Enter') return
          event.preventDefault()
          submit()
        }}/>
    </label>
    <button type="button" className="secondary" disabled={!text.trim()} onClick={submit}>Preview request</button>
  </>
}
