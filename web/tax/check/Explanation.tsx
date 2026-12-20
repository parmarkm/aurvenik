import type { TaxDocument, TaxResult } from '../../../shared/tax'
import { states, activityNames } from '../../../shared/siteOptions'
import { flows } from '../options'
import { Detail, Total, rupees } from './Details'
import { buyers } from './Facts'
import './check.css'

type Props = { document: TaxDocument; result: TaxResult }

function Context({ document: doc, result }: Props) {
  return <div className="gst-context">
    <p>{flows[doc.flow]} · {doc.reference} · {doc.date} · {activityNames[doc.activity]}</p>
    <p>{result.site.code} · {states[result.site.stateCode]} · GSTIN {result.registration.gstin}</p>
    {result.destination && <p>To {result.destination.code} · {states[result.destination.stateCode]} · GSTIN {result.receiving?.gstin}</p>}
    {doc.counterparty && <p>{doc.flow === 'purchase' ? 'Supplier' : 'Customer'} · {doc.counterparty}</p>}
    <p>Supplier in {states[result.supplierState]}{doc.shipFrom && ' · Dispatch from ' + states[doc.shipFrom]}</p>
    <p>Recipient · {buyers[doc.buyer]}{doc.recipientState && ' · ' + states[doc.recipientState]}</p>
    {doc.valuation && <p>Valuation basis · {doc.valuation}</p>}
  </div>
}

function Movement({ document }: Pick<Props, 'document'>) {
  return <div className="gst-total">
    <h3>Stock movement · Same GSTIN</h3>
    <p>No taxable supply calculated. Keep the stock movement evidence.</p>
    <ul>{document.lines.map((line, i) => <li key={i}>{line.item} · {rupees(line.amount)}</li>)}</ul>
  </div>
}

export function Explanation({ document: doc, result }: Props) {
  return <div className="gst-check workspace-stack">
    <section className="workspace-card workspace-stack" aria-label="Tax breakdown">
      <h2>Tax breakdown</h2>
      <Context document={doc} result={result}/>
      {result.movement && <Movement document={doc}/>}
      {result.totals && <Total totals={result.totals} round={doc.roundRupee} flow={doc.flow}/>}
    </section>
    {result.lines.map((line, i) => <Detail key={i} line={doc.lines[i]} assessment={line} n={i + 1}/>)}
    <section className="workspace-card workspace-stack">
      <h2>Document checks</h2>
      <ul className="gst-requirements">{result.requirements.map(text => <li key={text}>{text}</li>)}</ul>
      <p>Practice only. No invoice is issued and no entry is posted.</p>
    </section>
  </div>
}
