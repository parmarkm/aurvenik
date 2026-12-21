import { useEffect, useRef } from 'react'
import { CheckCircle2 } from 'lucide-react'
import type { OtpView } from '../../../shared/otpSettings'
import { Switch } from '../Switch'
import { initialFields, needsToken } from './form'
import { useGateway, useGatewayView, type Gateway, type Props } from './useOtpGateway'

function Credentials({ gateway }: { gateway: Gateway }) {
  const { draft, view, edit } = gateway
  const required = needsToken(view, draft.url)
  return <>
    <label>Gateway URL
      <input type="url" autoComplete="off" spellCheck={false} maxLength={2048} required
        placeholder="https://gateway.example.com/send" value={draft.url}
        onChange={event => edit({ ...draft, url: event.target.value, token: '' })}/>
    </label>
    <div>
      <label>Bearer token
        <input type="password" autoComplete="new-password" maxLength={4096} required={required}
          value={draft.token} placeholder={required ? 'Enter the gateway token' : 'Leave blank to keep the saved token'}
          onChange={event => edit({ ...draft, token: event.target.value })}/>
      </label>
      <p>{required ? 'Enter the token for this URL without the Bearer prefix.' :
        'The saved token stays private. Enter one here only to replace it.'} Keep tokens out of prompts.</p>
    </div>
  </>
}

function Toggle({ gateway }: { gateway: Gateway }) {
  const { view, draft, edit } = gateway
  const hint = draft.enabled ? 'Staff still need permission before each code. Saving sends no message.' :
    view.enabled ? 'Saving clears the gateway and cancels pending codes. Turning it back on requires a new setup.' :
    'Turn on to configure a gateway. Walk-in sales and customer profiles are always available.'
  return <Switch label="Enable customer OTP" checked={draft.enabled} hint={hint}
    toggle={() => edit(initialFields(view, draft.enabled ? 'disable' : 'enable'))}/>
}

function Actions({ gateway, reload }: { gateway: Gateway; reload: () => void }) {
  const { error, busy, changed, discard, saved } = gateway
  const recovery = error?.pending || error?.stale
  return <footer className="settings-actions">
    {error ? <span role="alert">{error.message}</span> :
      saved && !changed && <span role="status"><CheckCircle2 size={16}/>OTP settings saved</span>}
    {recovery ? <button type="button" className="secondary" onClick={reload}>Reload settings</button> :
      changed && <button type="button" className="secondary" disabled={busy} onClick={discard}>Discard</button>}
    {!error?.stale && <button type="submit" className="primary" disabled={!changed || busy}>
      {busy ? 'Saving…' : error?.pending ? 'Retry save' : 'Save changes'}
    </button>}
  </footer>
}

type EditorProps = Props & { initial: OtpView; reload: () => void }

function Editor(props: EditorProps) {
  const gateway = useGateway(props.initial, props)
  const { view, draft, error, busy, submit } = gateway
  const form = useRef<HTMLFormElement>(null)
  useEffect(() => {
    if (window.matchMedia('(max-width: 800px)').matches) form.current?.scrollIntoView({ block: 'start' })
  }, [])
  return <form ref={form} className="settings-card" aria-label="OTP settings" autoComplete="off"
    onSubmit={event => { event.preventDefault(); void submit() }}>
    <fieldset className="settings-body" disabled={busy || !!error?.pending || error?.stale}>
      <div>
        <h2>Phone verification</h2>
        <p>One-time codes are currently <strong>{view.enabled && view.hasToken ? 'on' : 'off'}</strong> at the counter.</p>
        {view.enabled && !view.hasToken && <p role="alert">The saved token is unavailable. Enter a new token to resume delivery.</p>}
        {view.enabled && !view.revision && <p>The server provides this gateway. Saving here overrides that setup.</p>}
      </div>
      <Toggle gateway={gateway}/>
      {draft.enabled && <Credentials gateway={gateway}/>}
    </fieldset>
    <Actions gateway={gateway} reload={props.reload}/>
  </form>
}

export default function OtpPanel(props: Props) {
  const { view, failed, reload, refreshed } = useGatewayView()
  function refresh() {
    props.mark(false)
    reload()
  }
  if (failed) return <div className="settings-card settings-body">
    <p role="alert">Unable to load OTP settings. Check the connection and your access.</p>
    <button type="button" className="secondary" onClick={reload}>Retry</button>
  </div>
  if (!view) return <p role="status">Loading OTP settings…</p>
  const intent = refreshed ? { action: 'open' as const } : props.intent
  return <Editor {...props} intent={intent} initial={view} reload={refresh}/>
}
