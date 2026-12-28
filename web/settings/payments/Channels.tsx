import { methodNames, paymentMethods, type ChannelPayments } from '../../../shared/paymentSettings'

type Method = keyof typeof methodNames

function update(rules: ChannelPayments, method: Method, enabled: boolean): ChannelPayments {
  const listed = paymentMethods.filter(key => key === method ? enabled : rules.enabled.includes(key))
  if (!listed.length) return rules
  return { enabled: listed, default: listed.includes(rules.default) ? rules.default : listed[0],
    split: rules.split.filter(key => listed.includes(key)) }
}

function Modes({ rules, change }: { rules: ChannelPayments; change: (rules: ChannelPayments) => void }) {
  return <div className="workspace-stack">{paymentMethods.map(method => <div className="books-row" key={method}>
    <label><input type="checkbox" checked={rules.enabled.includes(method)}
      disabled={rules.enabled.length === 1 && rules.enabled[0] === method}
      onChange={event => change(update(rules, method, event.target.checked))}/> {methodNames[method]}</label>
    <label><input type="checkbox" checked={rules.split.includes(method)} disabled={!rules.enabled.includes(method)}
      onChange={event => change({ ...rules, split: paymentMethods.filter(key =>
        key === method ? event.target.checked : rules.split.includes(key)) })}/> Allow {methodNames[method]} in split</label>
  </div>)}</div>
}

export function Channel({ name, rules, change }: { name: string; rules: ChannelPayments; change: (rules: ChannelPayments) => void }) {
  return <fieldset className="workspace-card workspace-stack">
    <legend>{name}</legend>
    <Modes rules={rules} change={change}/>
    <label className="workspace-label">Default for {name}
      <select className="workspace-control" value={rules.default} onChange={event => change({ ...rules, default: event.target.value as Method })}>
        {rules.enabled.map(key => <option key={key} value={key}>{methodNames[key]}</option>)}
      </select>
    </label>
  </fieldset>
}

export function ChannelReview({ name, policy }: { name: string; policy: ChannelPayments }) {
  const labels = (methods: Method[]) => methods.map(method => methodNames[method]).join(', ')
  return <p><strong>{name}</strong> · {labels(policy.enabled)} · Default {methodNames[policy.default]} · {
    policy.split.length > 1 ? 'Split ' + labels(policy.split) : 'Split unavailable'
  }</p>
}
