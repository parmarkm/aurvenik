import { SandboxDesk } from '../../upiSandbox/SandboxDesk'
import { useEffect, useState } from 'react'
import { paymentSettingsCommand, type PaymentSettingsCommand, type PaymentSettingsView, type PaymentPolicy } from '../../../shared/paymentSettings'
import { Modal } from '../../Modal'
import { newId } from '../../operation'
import { request } from '../../request'
import { usePaymentConfirmation } from '../../paymentOps/useConfirmation'
import { Channel, ChannelReview } from './Channels'
import { GatewayTest } from './GatewayTest'
import type { PaymentSettingsIntent } from './useSection'

const endpoint = '/api/settings/payments'
type Props = { intent: PaymentSettingsIntent; mark: (dirty: boolean) => void; block: (busy: boolean) => void }

function usePanel(intent: PaymentSettingsIntent, done: () => void) {
  const [view, show] = useState<PaymentSettingsView>()
  const [draft, change] = useState<PaymentPolicy>()
  const [error, explain] = useState('')
  const [saved, notify] = useState('')
  const [version, refresh] = useState(0)
  function reload() { refresh(n => n + 1) }
  useEffect(() => {
    let active = true
    explain('')
    request<PaymentSettingsView>(endpoint).then(state => {
      if (!active) return
      show(state)
      change(intent.action === 'drafts' && version === 0 ? { ...state.policy, demandDraft: intent.enabled } : state.policy)
    }).catch(cause => { if (active) explain(cause.message) })
    return () => { active = false }
  }, [intent, version])
  const approval = usePaymentConfirmation<PaymentSettingsCommand, PaymentSettingsView>({
    endpoint, key: 'aurvenik.pending.payment-settings.v1', parse: value => paymentSettingsCommand.parse(value),
    saved: () => { notify('Payment settings saved.'); done(); reload() },
  })
  return { view, draft, change, saved, error, reload, approval }
}

function Rules({ draft, change, disabled }: { draft: PaymentPolicy; change: (rules: PaymentPolicy) => void; disabled: boolean }) {
  return <fieldset className="workspace-stack" disabled={disabled}>
    <Channel name="Dine in" rules={draft.dineIn} change={dineIn => change({ ...draft, dineIn })}/>
    <Channel name="Takeaway" rules={draft.takeaway} change={takeaway => change({ ...draft, takeaway })}/>
    <label><input type="checkbox" checked={draft.demandDraft}
      onChange={event => change({ ...draft, demandDraft: event.target.checked })}/> Enable demand draft for credit invoices</label>
    <label className="workspace-label">Gateway for testing
      <select className="workspace-control" value={draft.gateway} onChange={event =>
        change({ ...draft, gateway: event.target.value === 'simulated' ? 'simulated' : 'off' })}>
        <option value="off">Off</option><option value="simulated">Simulated gateway</option>
      </select>
    </label>
  </fieldset>
}

function PolicyReview({ command, panel, close }: {
  command: PaymentSettingsCommand; panel: ReturnType<typeof usePanel>; close: () => void
}) {
  const { approval } = panel
  return <Modal title="Review payment settings" close={!approval.pending && !approval.busy ? close : undefined}>
    {approval.pending && <p>Confirmation pending. Retry to recover this settings change.</p>}
    <ChannelReview name="Dine in" policy={command.policy.dineIn}/>
    <ChannelReview name="Takeaway" policy={command.policy.takeaway}/>
    <p>Demand draft {command.policy.demandDraft ? 'enabled' : 'off'} · Gateway test {command.policy.gateway}</p>
    {approval.error && <p role="alert">{approval.error}</p>}
    <div className="actions">
      {!approval.pending && <button className="secondary" onClick={close}>Edit settings</button>}
      {approval.error && !approval.pending && <button className="secondary" onClick={() => { close(); panel.reload() }}>Reload settings</button>}
      <button className="primary" disabled={approval.busy} onClick={() => void approval.confirm(command)}>
        {approval.busy ? 'Saving…' : approval.pending ? 'Retry settings confirmation' : 'Confirm payment settings'}
      </button>
    </div>
  </Modal>
}

export function PaymentsPanel({ intent, mark, block }: Props) {
  const [review, prepare] = useState<PaymentSettingsCommand>()
  const panel = usePanel(intent, () => prepare(undefined))
  const { view, draft, change, approval } = panel
  const dirty = !!view && !!draft && JSON.stringify(view.policy) !== JSON.stringify(draft)
  useEffect(() => { mark(dirty); return () => mark(false) }, [dirty, mark])
  useEffect(() => { block(approval.busy); return () => block(false) }, [approval.busy, block])
  const reviewed = approval.pending ?? review
  return <div className="workspace-stack">
    <section className="settings-card settings-body workspace-stack">
      <h2>Payments</h2>
      <p>{view?.outlet ?? (view?.scope === 'counter' ? 'Standalone counter' : 'Active mapped outlet')}</p>
      {panel.saved && <p role="status">{panel.saved}</p>}
      {panel.error && <div><p role="alert">{panel.error}</p><button className="secondary" onClick={panel.reload}>Retry payment settings</button></div>}
      {!draft && !panel.error && <p role="status">Loading payment settings…</p>}
      {draft && <Rules draft={draft} change={change} disabled={approval.busy}/>}
      {view && draft && <button className="primary" disabled={!dirty || approval.busy} onClick={() =>
        prepare({ id: newId(), scope: view.scope, revision: view.revision, policy: draft })}>Review payment settings</button>}
    </section>
    {view?.policy.gateway === 'simulated' && <GatewayTest focus={intent.action === 'test'}/>}
    <SandboxDesk/>
    {intent.action === 'test' && view?.policy.gateway === 'off' && <p>Save Simulated gateway to open the test.</p>}
    {reviewed && <PolicyReview command={reviewed} panel={panel} close={() => prepare(undefined)}/>}
  </div>
}
