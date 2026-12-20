import { useId, useState, type FormEvent } from 'react'
import { materialPlanningSchema, newMaterialSchema, planningKeys, type MaterialItem, type NewMaterial } from '../../shared/materialCatalog'
import { materialProfileSchema, type MaterialProfileInput } from '../../shared/materialProfile'
import type { CatalogFields } from '../../shared/catalogPrompt'
import { ApiError } from '../api'
import { Modal } from '../Modal'
import { newId } from '../operation'
import { commitMaterial, pendingMaterial } from './catalogRecovery'
import './planningFields.css'

type Kind = MaterialItem['kind']
type Command = NewMaterial | MaterialProfileInput
export type EditorDraft =
  | { item: MaterialItem; fields?: CatalogFields }
  | { kind: Kind; name: string; fields?: CatalogFields }
  | { pending: Command }
type Props = { items: MaterialItem[]; draft: EditorDraft; close: () => void; saved: (item: MaterialItem) => void }

function initialFields(draft: EditorDraft, items: MaterialItem[]) {
  if ('item' in draft) return { ...draft.item, ...draft.fields, version: draft.item.version ?? 0 }
  if (!('pending' in draft)) return { name: draft.name, kind: draft.kind, ...draft.fields }
  const input = draft.pending
  if (!('version' in input)) return input
  const item = items.find(entry => entry.code === input.code)
  // Pending changes may have deliberately cleared optional fields.
  return { name: item?.name, kind: item?.kind, category: item?.category, ...input }
}

type Fields = Partial<MaterialItem>

function parseForm(form: HTMLFormElement, fields: Fields) {
  const data = new FormData(form)
  const text = (key: string) => String(data.get(key) ?? '').trim()
  const quantity = (key: string) => text(key) ? Number(text(key)) : undefined
  const details = {
    operationId: newId(), hsn: text('hsn') || undefined, gtin: text('gtin') || undefined,
    reorderLevel: quantity('reorderLevel'),
    leadDays: quantity('leadDays'), shelfLifeDays: quantity('shelfLifeDays'),
    coverDays: quantity('coverDays'), safetyDays: quantity('safetyDays'),
  }
  if (fields.version !== undefined) {
    return materialProfileSchema.safeParse({ ...details, version: fields.version, code: fields.code })
  }
  return newMaterialSchema.safeParse({
    ...details, kind: text('kind'), name: text('name'), category: text('category'), code: text('code') || undefined,
  })
}

function useSave(fields: Fields, initial: Command | undefined, saved: Props['saved']) {
  const [pending, retry] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [error, warn] = useState('')
  async function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const parsed = pending ? { success: true as const, data: pending } : parseForm(event.currentTarget, fields)
    if (!parsed.success) return warn(parsed.error.issues[0].message)
    setBusy(true)
    warn('')
    let item: MaterialItem
    try {
      item = await commitMaterial(parsed.data)
    } catch (cause) {
      const stored = pendingMaterial()
      retry(stored)
      if (cause instanceof ApiError && cause.status < 500) warn(cause.message)
      else warn(stored ? 'Save unconfirmed. Retry the same details.' : 'Allow session storage to save materials.')
      return
    } finally { setBusy(false) }
    saved(item)
  }
  return { pending, busy, error, confirm }
}

function Identity({ fields, items, kind, change }: {
  fields: Fields; items: MaterialItem[]; kind?: Kind; change: (kind: Kind) => void
}) {
  const id = useId()
  const locked = fields.version !== undefined
  const categories = [...new Set(items.filter(item => item.kind === kind).map(item => item.category))].sort()
  return <>
    <label className="workspace-label">Material name<input name="name" className="workspace-control"
      required maxLength={64} defaultValue={fields.name} disabled={locked}/></label>
    <label className="workspace-label">Material type<select name="kind" className="workspace-control"
      value={kind ?? ''} disabled={locked} onChange={event => change(event.target.value === 'packaging' ? 'packaging' : 'ingredient')}>
      {!kind && <option value="">Unavailable</option>}
      <option value="ingredient">Ingredient</option><option value="packaging">Packaging</option>
    </select></label>
    <label className="workspace-label">Item code<input name="code" className="workspace-control"
      maxLength={32} placeholder="Auto-assigned" defaultValue={fields.code} disabled={locked}/></label>
    <label className="workspace-label">Category<input name="category" className="workspace-control" required
      list={id} maxLength={32} placeholder="Choose or enter" defaultValue={fields.category} disabled={locked}/></label>
    <datalist id={id}>{categories.map(category => <option key={category} value={category}/>)}</datalist>
  </>
}

function Details({ fields, kind }: { fields: Fields; kind?: Kind }) {
  const units = kind === 'ingredient' ? ' (g)' : kind === 'packaging' ? ' (units)' : ''
  return <>
    <label className="workspace-label">Supplier GTIN<input name="gtin" className="workspace-control" inputMode="numeric"
      maxLength={14} defaultValue={fields.gtin} placeholder="Optional"/></label>
    <label className="workspace-label">HSN<input name="hsn" className="workspace-control" inputMode="numeric"
      maxLength={8} defaultValue={fields.hsn} placeholder="Optional"/></label>
    <label className="workspace-label">Reorder level{units}<input name="reorderLevel" className="workspace-control"
      type="number" min={0} step={1} max={100000000} defaultValue={fields.reorderLevel} placeholder="Optional"/></label>
  </>
}

const dayLabels = {
  leadDays: 'Lead time (days)', shelfLifeDays: 'Shelf life on arrival (days)',
  coverDays: 'Days between deliveries', safetyDays: 'Safety stock (days)',
}

function PlanningFields({ fields }: { fields: Fields }) {
  const expanded = planningKeys.some(key => fields[key] !== undefined)
  return <details className="planning-fields" open={expanded}>
    <summary className="workspace-disclosure">Purchase planning</summary>
    <p>Use whole days. Leave lead time blank to use the supplier or default estimate. Each lot keeps its recorded expiry.</p>
    <div className="workspace-fields">
      {planningKeys.map(key => {
        const rule = materialPlanningSchema.shape[key].unwrap()
        return <label key={key} className="workspace-label">{dayLabels[key]}
          <input className="workspace-control" type="number" inputMode="numeric" name={key} step={1}
            min={rule.minValue!} max={rule.maxValue!} defaultValue={fields[key]} placeholder={rule.minValue + '–' + rule.maxValue}/>
        </label>
      })}
    </div>
  </details>
}

export function MaterialEditor(props: Props) {
  const [initial] = useState(() => 'pending' in props.draft ? props.draft.pending : pendingMaterial())
  const [fields] = useState<Fields>(() => initialFields(initial ? { pending: initial } : props.draft, props.items))
  const [kind, change] = useState(fields.kind)
  const { pending, busy, confirm, error } = useSave(fields, initial, props.saved)
  const edit = fields.version !== undefined
  const action = edit ? 'Confirm changes' : 'Confirm material'
  return <Modal title={edit ? 'Edit material' : 'Add material'} close={busy ? undefined : props.close}>
    <form className="workspace-stack material-editor" onSubmit={confirm}>
      <p>{edit ? 'Clear an optional field to remove its saved value.' : 'Receive stock separately after adding the material.'}</p>
      <fieldset className="workspace-fields" disabled={busy || !!pending}>
        <Identity fields={fields} items={props.items} kind={kind} change={change}/>
        <Details fields={fields} kind={kind}/>
        <PlanningFields fields={fields}/>
      </fieldset>
      {error && <p className="workspace-error" role="alert">{error}</p>}
      {pending && !error && <p className="workspace-status" role="status">Save unconfirmed. Retry the same details.</p>}
      <button className="primary" disabled={busy}>{busy ? 'Saving…' : pending ? 'Retry save' : action}</button>
    </form>
  </Modal>
}
