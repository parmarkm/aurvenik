import type { BillingView } from '../../shared/billing'
import { taxDecimal } from '../../shared/tax'
import { Input, Select } from './fields'
import { source, stamp, type Draft } from './navigation'

export function Adjust({ view, intent }: { view: BillingView; intent: Draft }) {
  const { action, revision } = intent
  const note = action === 'credit' || action === 'debit'
  const rows = view.rows.filter(row => note
    ? (row.kind === 'issue' || row.kind === 'fulfil') && (action === 'credit' || row.settlement === 'credit') : row.open)
  const selected = rows.find(row => row.revision === revision)
  const options = rows.map(row => [row.id, source(row) + (row.readyAt ? ' · ' + stamp(row.readyAt) : '')])
  return <>
    {revision !== undefined && !selected && <p role="alert">B{revision} is unavailable for this action.</p>}
    {!rows.length && <p role="status">No eligible {note ? 'sales' : 'pre-orders'}.</p>}
    <Select name="original" label={note ? 'Original sale' : 'Pre-order'} defaultValue={selected?.id ?? ''}
      options={Object.fromEntries([['', 'Select entry'], ...options])}/>
    {note && <div className="workspace-fields">
      <Input name="line" label="Original line" type="number" min={1} max={30} defaultValue={intent.line ?? 1}/>
      <Input name="amount" label="Adjustment before tax (₹)" inputMode="decimal"
        defaultValue={intent.amount === undefined ? '' : taxDecimal(intent.amount)}/>
    </div>}
    {action !== 'fulfil' && <Input name="reason" label="Reason" maxLength={200} placeholder="Exclude personal details"/>}
  </>
}
