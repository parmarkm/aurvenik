import { useState } from 'react'
import { rulesFor, type PosDraft, type PosView } from '../../shared/posBilling'
import { activityNames } from '../../shared/siteOptions'
import { taxDecimal, type TaxRule } from '../../shared/tax'
import { inr } from '../rupee'
import { Input, Select } from './fields'

type Config = NonNullable<PosDraft['config']>

function describe({ rule, revision }: TaxRule) {
  const rate = rule.treatment === 'taxable' ? 'GST ' + taxDecimal(rule.gstBps) + '%' : rule.treatment === 'nil' ? 'Nil-rated' : 'Exempt'
  const cess = rule.cessBps ? ' + cess ' + taxDecimal(rule.cessBps) + '%' : ''
  const code = rule.supply === 'goods' ? 'HSN ' : 'SAC '
  return '#' + revision + ' · ' + activityNames[rule.activity] + ' · ' + code + rule.code + ' · ' + rate + cess
}

export function ItemRules({ view, config }: { view: PosView; config: Config }) {
  return <ul className="books-list">{config.items.map(({ productId, ruleId }) => {
    const product = view.menu.products.find(row => row.id === productId)
    const match = rulesFor(view, config.siteId, productId).find(row => row.id === ruleId)
    return <li key={productId}>
      <strong>{product?.name ?? productId}</strong>
      {product?.active && match ? <div>
        <p>{describe(match)}</p>
        <p>{match.rule.from} to {match.rule.through}</p>
      </div> : <span className="workspace-error">Item or rule unavailable · Review required</span>}
    </li>
  })}</ul>
}

function choices(view: PosView, siteId: string) {
  return view.menu.products.filter(p => p.active).map(({ id, name, price }) => ({
    id, name, price, rules: rulesFor(view, siteId, id),
  }))
}

function Unavailable({ names }: { names: string[] }) {
  if (!names.length) return null
  return <details>
    <summary className="workspace-disclosure">No eligible rule · {names.length} items</summary>
    <p>{names.join(', ')}. Review dated sale rules in Books → GST &amp; tax.</p>
  </details>
}

function Available({ view, siteId }: { view: PosView; siteId: string }) {
  const products = choices(view, siteId)
  const current = view.active?.config
  const prior = new Map(current?.siteId === siteId ? current.items.map(i => [i.productId, i.ruleId]) : [])
  const [selected, set] = useState(prior)
  const missing = products.filter(p => !p.rules.length)
  const eligible = products.filter(p => p.rules.length)
  function selectMatches() {
    const next = new Map(selected)
    for (const row of eligible) if (row.rules.length === 1) next.set(row.id, row.rules[0].id)
    set(next)
  }
  return <>
    <div className="books-row">
      <h3>Menu coverage · {eligible.length} eligible</h3>
      {eligible.some(p => p.rules.length === 1) &&
        <button type="button" className="workspace-disclosure" onClick={selectMatches}>Select single matches</button>}
    </div>
    <p>Choose one GST rule per covered item. Check the activity and supply type against your approved rules.</p>
    <ul className="books-list">{eligible.map(p => <MenuRule key={p.id} product={p} value={selected.get(p.id)}
      choose={value => set(new Map(selected).set(p.id, value))}/>)}</ul>
    <Unavailable names={missing.map(p => p.name)}/>
  </>
}

type Choice = { product: ReturnType<typeof choices>[number]; value?: string; choose: (value: string) => void }

function MenuRule({ product: p, value, choose }: Choice) {
  const selected = p.rules.find(r => r.id === value)
  return <li>
    <input type="hidden" name="productId" value={p.id}/>
    <label className="workspace-label">
      {p.name} · {inr(p.price)}
      <select className="workspace-control" aria-label={'Rule for ' + p.name} name="ruleId"
        value={selected?.id ?? ''} onChange={e => choose(e.target.value)}>
        <option value="">Exclude from POS</option>
        {p.rules.map(r => <option key={r.id} value={r.id}>{describe(r)}</option>)}
      </select>
    </label>
    {selected && <span>{selected.rule.from} to {selected.rule.through}</span>}
    {value && !selected && <span className="workspace-error">Previous rule unavailable</span>}
  </li>
}

export function PosRules({ view }: { view: PosView }) {
  const prior = view.active?.config
  const sites = view.sites.filter(site => !view.outletId || site.id === view.outletId)
  const selected = sites.find(s => s.id === prior?.siteId)
  const [siteId, choose] = useState(selected?.id ?? (sites.length === 1 ? sites[0].id : ''))
  return <>
    <div className="billing-grid">
      <Select label="Selling site" name="siteId" value={siteId} onChange={e => choose(e.target.value)}
        options={Object.fromEntries([['', 'Select site'], ...sites.map(s => [s.id, s.code + ' · ' + s.location])])}/>
      <Input label="FSSAI number (optional)" name="fssai" required={false} inputMode="numeric"
        pattern="[0-9]{14}" maxLength={14} title="Enter 14 digits" defaultValue={prior?.fssai}/>
    </div>
    <Input label="Supplier address" name="supplierAddress" maxLength={180} defaultValue={prior?.supplierAddress || view.info.address}/>
    {!sites.length && <p role="alert">Record a selling site before setting up billing.</p>}
    {siteId && <Available key={siteId} view={view} siteId={siteId}/>}
  </>
}

export function draftConfig(data: FormData): Config {
  const text = (name: string) => String(data.get(name) ?? '').trim()
  const rules = data.getAll('ruleId')
  const items = data.getAll('productId').flatMap((id, index) =>
    rules[index] ? [{ productId: String(id), ruleId: String(rules[index]) }] : [])
  if (!items.length) throw new Error('Select a GST rule for at least one item before reviewing.')
  return { siteId: text('siteId'), supplierAddress: text('supplierAddress'), fssai: text('fssai'), items }
}
