import type { TaxBook } from '../../../shared/tax'
import { Choice } from '../Choice'
import { type Editor, siteChoice, treatmentChoice } from './draft'
import { evidence, evidenceFields } from './options'
import { activityChoices, flows, siteChoices, supplies, treatments } from '../options'

type ScopeProps = Editor & { book: TaxBook }

export function ScopeFields({ book, fields: f, patch }: ScopeProps) {
  const locked = !!f.replaces
  const sites = siteChoices(book.sites)
  const site = book.sites.find(s => s.id === f.siteId)
  const activities = activityChoices(site)
  return <div className="gst-rule-grid">
    <Choice label="Operating site" options={sites} value={f.siteId} disabled={locked}
      onChange={siteId => patch(siteChoice(book, f, siteId))}/>
    <Choice label="Activity" options={activities} value={f.activity} disabled={locked || !site}
      onChange={activity => patch({ activity })}/>
    <Choice label="Transaction" options={flows} value={f.flow} disabled={locked} onChange={flow => patch({ flow })}/>
    <label className="workspace-label">Item reference
      <input className="workspace-control" required readOnly={locked} maxLength={100} value={f.item ?? ''}
        onChange={e => patch({ item: e.target.value })}/>
    </label>
    <Choice label="Supply type" options={supplies} value={f.supply} disabled={locked}
      onChange={supply => patch({ supply, code: '' })}/>
    <label className="workspace-label">{f.supply === 'restaurant' ? 'SAC' : 'HSN'} code
      <input className="workspace-control" required inputMode="numeric" disabled={!f.supply}
        maxLength={f.supply === 'restaurant' ? 6 : 8} value={f.code ?? ''} onChange={e => patch({ code: e.target.value })}/>
    </label>
  </div>
}

export function RateFields({ fields: f, patch }: Editor) {
  const taxable = f.treatment === 'taxable'
  return <div className="gst-rule-grid">
    <Choice label="Tax treatment" options={treatments} value={f.treatment} onChange={value => patch(treatmentChoice(value))}/>
    <label className="workspace-label">GST rate (%)
      <input className="workspace-control" inputMode="decimal" required disabled={!taxable}
        value={f.gstBps ?? ''} onChange={e => patch({ gstBps: e.target.value })}/>
    </label>
    <label className="workspace-label">Cess rate (%)
      <input className="workspace-control" inputMode="decimal" required disabled={!taxable}
        value={f.cessBps ?? ''} onChange={e => patch({ cessBps: e.target.value })}/>
    </label>
    <label className="gst-rule-check">
      <input type="checkbox" checked={f.reverse} disabled={!taxable} onChange={e => patch({ reverse: e.target.checked })}/>
      Reverse charge
    </label>
  </div>
}

export function EvidenceFields({ fields: f, patch }: Editor) {
  return <div className="gst-rule-grid">
    {evidenceFields.map(key => <label key={key} className="workspace-label">{evidence[key]}
      <input className="workspace-control" required minLength={2} maxLength={200}
        value={f[key] ?? ''} onChange={e => patch({ [key]: e.target.value })}/>
    </label>)}
  </div>
}
