import { useEffect, useState } from 'react'
import { fromReference } from '../../shared/formula'
import type { Reference } from '../../shared/reference'
import type { ReferenceCard } from '../../shared/studio'
import type { StudioClient } from '../studioClient'
import { Guide } from './Guide'

type Props = { client: StudioClient; card: ReferenceCard }

function Coverage({ book, card }: { book: Reference; card: ReferenceCard }) {
  const rows = book.variants.map(variant => {
    const unresolved = variant.totals.filter(line => !card.mappings[line.ref]).map(line => line.ref)
    const gaps = [...variant.missing]
    if (unresolved.length) gaps.push('Check material matches for ' + unresolved.join(', ') + '.')
    return { sku: variant.sku, gaps }
  })
  const incomplete = rows.filter(row => row.gaps.length)
  return <details>
    <summary className="workspace-disclosure">Source coverage · {rows.length} imported · {incomplete.length} need review</summary>
    <p>These checks cover the source and the matches on this receipt. Verify the draft and safety limits separately.</p>
    {incomplete.map(({ sku, gaps }) => <p key={sku}><strong>{sku}</strong> · {gaps.join(' ')}</p>)}
  </details>
}

function Source({ client, card, book }: Props & { book: Reference }) {
  const { intent } = client
  const first = book.variants.find(row => row.sku === intent?.sku || row.productId === intent?.productId)
  const [sku, select] = useState((first ?? book.variants[0]).sku)
  const variant = book.variants.find(v => v.sku === sku)!
  const guide = book.guides.find(g => g.productId === variant.productId)
  function copy() {
    const formula = fromReference(book, variant, card.mappings)
    client.go('library', client.intent?.action === 'getReference' ? undefined : client.intent, { referenceId: card.id, formula, reason: 'Review ' + card.packageId + ' · ' + sku })
  }
  return <div className="workspace-stack">
    <label className="workspace-label">Reference variant
      <select className="workspace-control" value={sku} onChange={e => select(e.target.value)}>
        {book.variants.map(v => <option key={v.sku} value={v.sku}>{v.sku} · {v.name} · {v.diet}</option>)}
      </select>
    </label>
    <div className="workspace-fields"><strong>{variant.yieldUnits} × {variant.targetUnitMg / 1000} g</strong>
      <button className="secondary" onClick={copy}>Review as draft</button></div>
    {variant.missing.map((v, i) => <p key={i}>{v}</p>)}
    {guide && <Guide key={sku} book={book} guide={guide} section={intent?.section}/>}
  </div>
}

function Reader({ client, card }: Props) {
  const [book, show] = useState<Reference>()
  const [error, warn] = useState(false)
  const read = client.reference
  useEffect(() => {
    let active = true
    read(card.id).then(b => { if (active) show(b) }).catch(() => { if (active) warn(true) })
    return () => { active = false }
  }, [card.id, read])
  if (error) return <p role="alert">Could not retrieve this private reference. Check access and reopen it.</p>
  if (!book) return <p role="status">Loading the private guide…</p>
  return <><Coverage book={book} card={card}/><Source client={client} book={book} card={card}/></>
}

export function References(client: StudioClient) {
  const cards = client.book.references.toReversed()
  const product = client.intent?.productId
  const sku = client.intent?.sku
  const draft = client.book.drafts.some(d => d.formula.sku === sku || d.formula.productId === product)
  const auto = product && (client.intent?.action === 'getReference' || !draft)
    ? cards.find(c => c.skus.some(id => id.includes(product)))
    : sku && !draft ? cards.find(c => c.skus.includes(sku)) : undefined
  const [active, open] = useState(auto?.id)
  if (!cards.length) return client.intent?.action === 'getReference' ? <p role="status">Import the guide first.</p> : null
  return <section className="workspace-card workspace-stack">
    <h2>Saved references</h2>
    {product && client.intent?.action === 'getReference' && !auto && <p>Choose the source for {product}.</p>}
    {cards.map(card => <div className="workspace-stack" key={card.id}>
      <div className="workspace-fields"><strong>{card.packageId} · {card.scope}</strong>
        <button className="secondary" onClick={() => open(active === card.id ? undefined : card.id)}>
          {active === card.id ? 'Close reference' : 'Open reference'}</button></div>
      <details><summary className="workspace-disclosure">{card.skus.length} variants · Import receipt</summary>
        <p>{card.actor} · {new Date(card.at).toLocaleString()} · {card.id}</p>
        <p>{card.skus.join(', ')} · {Object.keys(card.mappings).length} material matches</p>
        <code>{card.digest}</code></details>
      {active === card.id && <Reader client={client} card={card}/>}
    </div>)}
  </section>
}
