import { useEffect, useState } from 'react'
import type { Reference } from '../../shared/reference'
import type { View } from './model'
import { Photos } from './Photos'

export function templatePages(reference: Reference, product: string) {
  const guide = reference.guides.find(row => row.productId === product)
  if (!guide) return []
  return reference.pages.filter(row => row.page >= guide.first && row.page <= guide.last && (
    row.titles.some(t => /template|actual size/i.test(t)) || /decorating template|companion template/i.test(row.text)
  ))
}

function Guide({ client, run, reference }: View & { reference: Reference }) {
  const product = run.formula.productId
  const guide = reference.guides.find(row => row.productId === product)
  if (!guide) return <p>Missing product in this pinned reference.</p>
  const pages = templatePages(reference, product)
  return <div className="workspace-stack">
    <p>{reference.revision} · Illustrative design for {product}. Confirm the variant and dimensions before use.</p>
    <Photos client={client} ids={[guide.cover, guide.designSheet]}/>
    {pages.length > 0 && <>
      <p>Print the matching template from the original PDF. Disable fit and verify its printed calibration bar.</p>
      {pages.map(row => <a key={row.page} className="secondary" target="_blank" rel="noopener noreferrer"
        href={client.file(reference.pdf) + '#page=' + row.pdfPage}>
        {row.titles.join(' · ') || 'Template'} · p. {row.page} / PDF {row.pdfPage}
      </a>)}
    </>}
  </div>
}

function Original(view: View) {
  const { reference } = view.client
  const { referenceId } = view.run
  const [data, set] = useState<Reference>()
  const [failed, fail] = useState(false)
  useEffect(() => {
    if (!referenceId) return
    let active = true
    reference(referenceId).then(book => { if (active) set(book) }).catch(() => { if (active) fail(true) })
    return () => { active = false }
  }, [referenceId, reference])
  if (data) return <Guide {...view} reference={data}/>
  return <p role="status">{failed ? 'Close and reopen to retry the private design.' : 'Loading private design…'}</p>
}

export function Design(view: View) {
  const [shown, show] = useState(false)
  if (!view.run.referenceId) return null
  return <details onToggle={e => show(e.currentTarget.open)}>
    <summary>Reference photos and true-scale templates</summary>
    {shown && <Original {...view}/>}
  </details>
}
