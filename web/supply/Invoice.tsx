import { supplyTotals, type MatchLine, type SupplyInvoice } from '../../shared/supply'
import { businessDate } from '../format'
import { Figures, price } from './Figures'
import type { View } from './model'

function Line({ view, line }: { view: View; line: MatchLine }) {
  const lot = view.delivery(line.receiptId)
  if (!lot) return <p>Delivery unavailable.</p>
  return <section className="workspace-stack supply-entry">
    <strong>{lot.code} · {view.items.get(lot.code)?.name}</strong>
    <p>{lot.reference} · Lot {lot.lot} · Received {view.quantity(lot.code, lot.accepted)}</p>
    <Figures values={{ Billed: view.quantity(lot.code, line.quantity), Base: price(line.base),
      Discount: price(line.discount), Freight: price(line.freight), 'Line total': price(supplyTotals([line]).total) }}/>
    <p>CGST {price(line.cgst)} · SGST {price(line.sgst)} · IGST {price(line.igst)} · Cess {price(line.cess)}</p>
  </section>
}

type Props = { view: View; invoice: SupplyInvoice; differences?: string[]; approved?: boolean }

export function Invoice({ view, invoice, differences, approved }: Props) {
  const { subtotal, tax, total } = supplyTotals(invoice.lines)
  return <>
    <strong>{invoice.supplier} · {invoice.invoiceNumber} · {businessDate(invoice.invoiceDate)}</strong>
    {invoice.gstin && <p>GSTIN · {invoice.gstin}</p>}
    {invoice.lines.map(line => <Line key={line.receiptId} line={line} view={view}/>)}
    <Figures values={{ Subtotal: price(subtotal), Tax: price(tax), Total: price(total) }}/>
    {!!differences?.length && <div className="workspace-error">
      <strong>{approved ? 'Differences accepted' : 'Differences to approve'}</strong>
      {differences.map((item, index) => <p key={index}>{item}</p>)}
    </div>}
    <p>Matching records the bill against existing stock. It does not receive stock, pay suppliers or claim tax credit.</p>
  </>
}
