import { useState } from 'react'
import type { StudioPreview } from '../../shared/studio'
import type { StudioClient } from '../studioClient'

type Props = { client: StudioClient; data: StudioPreview; cancel: () => void }
type Choices = { skus: string[]; mappings: Record<string, string> }
type Fields = Props & Choices & { update: (next: Choices) => void }

function Variants({ data, skus, mappings, update }: Fields) {
  function toggle(sku: string) {
    update({ mappings, skus: skus.includes(sku) ? skus.filter(row => row !== sku) : [...skus, sku] })
  }
  return <div className="studio-checks">{data.variants.map(row =>
    <label key={row.sku}>
      <input type="checkbox" disabled={row.status === 'conflict'} checked={skus.includes(row.sku)}
        onChange={() => toggle(row.sku)}/>
      <span><strong>{row.sku}</strong> · {row.name} · {row.status}
        {row.differences?.map((line, i) => <small key={i}>{line}</small>)}
        {row.missing.map((line, i) => <small key={i}>{line}</small>)}
      </span>
    </label>)}</div>
}

function Materials({ data, skus, mappings, client, update }: Fields) {
  function match(ref: string, code: string) {
    const next = { ...mappings }
    if (code) next[ref] = code
    else delete next[ref]
    update({ skus, mappings: next })
  }
  return <details><summary className="workspace-disclosure">Material matches · {
    data.materials.length - Object.keys(mappings).length} unresolved</summary>
    <p>Match only verified equivalents. Unresolved labels remain available for recipe development.</p>
    <datalist id="studio-codes">{client.book.materials.filter(m => m.kind === 'ingredient').map(m =>
      <option key={m.code} value={m.code}>{m.name}</option>)}</datalist>
    <div className="studio-grid">{data.materials.map(row =>
      <label className="workspace-label" key={row.ref}>{row.name} · {row.ref}
        <input className="workspace-control" placeholder="Ingredient code" list="studio-codes" value={mappings[row.ref] ?? ''}
          onChange={e => match(row.ref, e.target.value.toUpperCase())}/>
      </label>)}</div>
  </details>
}

function Counts({ data }: Props) {
  const c = data.counts
  const tally = (key: string) => data.variants.filter(row => row.status === key).length
  return <>
    <p><strong>{c.products} products · {c.variants} variants · {c.distinctSourceLabels} source labels</strong><br/>
      {c.preparedLines} consolidated rows · {c.fractionalGramLines} fractional grams · {c.pages} pages · {c.formFields} fields</p>
    <p>{c.variantsWithFractionalGrams} variants with fractional grams · {c.alternativeBatches} additional options · {
      c.formPages} worksheet pages</p>
    <p>{tally('new')} new · {tally('matched')} matched · {tally('changed')} changed · {tally('conflict')} conflicts</p>
    <details><summary className="workspace-disclosure">Source and expiry</summary>
      <p>{data.master} · {data.scope} · <code>{data.digest}</code></p>
      <p>Confirm before {new Date(data.expiresAt).toLocaleString()} or preview again.</p></details>
  </>
}

export function Selection(props: Props) {
  const { client, data, cancel } = props
  const product = client.intent?.productId
  const [choices, update] = useState<Choices>(() => ({
    skus: data.variants.filter(v => v.status !== 'conflict' && v.status !== 'changed' && (!product || product === v.productId))
      .map(v => v.sku), mappings: {},
  }))
  const fields = { ...props, ...choices, update }
  const canImport = client.book.actor.role !== 'chef'
  function review() {
    client.confirm({ action: 'commitReference', digest: data.digest, token: data.token, ...choices },
      'Import ' + choices.skus.join(', ') + ' with ' + Object.keys(choices.mappings).length + ' verified matches. Existing drafts stay unchanged.', cancel)
  }
  return <>
    <Counts {...props}/><Variants {...fields}/><Materials {...fields}/>
    <div className="workspace-fields">
      <button className="secondary" onClick={cancel}>Cancel preview</button>
      {canImport ? <button className="primary" disabled={!choices.skus.length} onClick={review}>Review import</button>
        : <p>Ask the Executive Chef or Owner to review this file.</p>}
    </div>
  </>
}
