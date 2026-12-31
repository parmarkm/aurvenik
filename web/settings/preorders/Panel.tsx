import { actionLabels, actions, type PreorderPolicy, type PolicyView } from '../../../shared/preorders'
import { changes } from '../../../shared/preorders/review'
import { staffRoleLabels, staffRoles } from '../../../shared/staff'
import { usePolicy, type PolicyProps } from './usePolicy'
import './policy.css'

type Props = { view: PolicyView; policy: PreorderPolicy; change: (value: PreorderPolicy) => void }

function Permissions({ view, policy, change }: Props) {
  return <>
    <h3>Assign staff to this outlet</h3>
    <p>Only assigned accounts can use their role permissions here. Owner accounts are already assigned.</p>
    {view.accounts.filter(user => user.role !== 'admin').map(({ username, role }) =>
      <label key={username}><input type="checkbox" checked={policy.assigned.some(row => row.username === username)}
        onChange={event => change({ ...policy, assigned: event.target.checked
          ? [...policy.assigned, { username, role }] : policy.assigned.filter(row => row.username !== username) })}/>
        {username} · {staffRoleLabels[role]}</label>)}
    <h3>Actions by role</h3>
    {staffRoles.map(role => <details key={role}>
      <summary>{staffRoleLabels[role]} · {policy.grants[role].length} of {actions.length}</summary>
      {actions.map(key => <label key={key}><input type="checkbox" checked={policy.grants[role].includes(key)}
        aria-label={staffRoleLabels[role] + ' · ' + actionLabels[key]} onChange={event => {
          const current = policy.grants[role]
          const next = event.target.checked ? [...current, key] : current.filter(item => item !== key)
          change({ ...policy, grants: { ...policy.grants, [role]: next } })
        }}/>{actionLabels[key]}</label>)}
    </details>)}
    <h3>Required at booking</h3>
    {(['address', 'pin'] as const).map(field => <label key={field}>
      <input type="checkbox" checked={policy[field]} onChange={event => change({ ...policy, [field]: event.target.checked })}/>
      {field === 'address' ? 'Billing address' : 'Postal PIN'} · {policy[field] ? 'Required' : 'Optional'}</label>)}
  </>
}

function History({ view, change }: Omit<Props, 'policy'>) {
  return <details><summary>History · {view.revision} revisions</summary>
    {[...view.history].reverse().map(row => <article key={row.id}>
      <strong>Revision {row.revision + 1} · {row.actor}</strong> <time>{new Date(row.at).toLocaleString('en-IN')}</time>
      <p>{row.reason}</p>
      {changes(row.before, row.policy).map(text => <p key={text}>{text}</p>)}
      <button className="secondary" onClick={() => change(row.policy)}>Prepare revision {row.revision + 1}</button>
    </article>)}
  </details>
}

export function PolicyPanel(props: PolicyProps) {
  const { view, policy, change, reason, explain, review, run, error, saved, busy, reset, back } = usePolicy(props)
  return <section className="settings-card policy-panel">
    <h2>Pre-order settings</h2>
    {saved && <p role="status">{saved}</p>}
    {error && <p role="alert">{error} <button disabled={busy} onClick={reset}>Reload settings</button></p>}
    {view && policy && <fieldset disabled={busy}>
      <p>{view.outlet} · Revision {view.revision}</p>
      {!view.enabled && <p>Preparation only. Staff actions still follow the previous rules.</p>}
      {!review ? <>
        <Permissions view={view} policy={policy} change={change}/>
        <History view={view} change={change}/>
        <label>Reason for change<input maxLength={160} value={reason} onChange={e => {
          props.mark(true)
          explain(e.target.value)
        }}/></label>
      </> : <>
        <h3>Review outlet settings</h3>
        <p>{review.draft.reason}</p>
        {review.result.changes.map(text => <p key={text}>{text}</p>)}
        {!review.result.changes.length && <p>Keep the settings shown.</p>}
        {!!review.result.open && <p>{review.result.open} open bookings. Check who can complete or cancel them after this change.</p>}
        {review.result.gaps.map(key => <p key={key}>No assigned operator · {actionLabels[key]}</p>)}
        <button className="secondary" onClick={back}>Edit settings</button>
      </>}
      <button className="primary" disabled={!reason.trim()} onClick={run}>{review ? 'Confirm settings' : 'Review settings'}</button>
      <button className="secondary" onClick={reset}>Discard changes</button>
    </fieldset>}
  </section>
}
