import { defaultBranding } from '../../shared/branding'
import type { Sale, SaleLine } from '../../shared/contracts'
import { businessDate, money, receiptNumber, time } from '../format'
import { merchantName, ReceiptFooter } from '../ReceiptBrand'
import { appearance } from './appearance'
import { logoUrl } from './logos'
import './invoice.css'

type Props = { sale: Omit<Sale, 'operationId'>; sample?: boolean }

function InvoiceHeading({ sale, sample }: Props) {
  const id = sale.receiptInfo?.branding?.primaryLogo ?? defaultBranding.primaryLogo
  return <div className="invoice-heading">
    {id !== 'none' && <img src={logoUrl(id)} alt="Primary logo" data-logo={id === 'aurvenik' ? 'icon' : 'wide'}/>}
    <div>
      <strong>INVOICE</strong>
      <span>{sample ? 'Preview' : 'Demo'} · {receiptNumber(sale.number)}</span>
    </div>
  </div>
}

function Parties({ sale }: Props) {
  const info = sale.receiptInfo
  const name = merchantName(info)
  return <div className="invoice-details">
    <div>
      Bill to
      <b>Walk-in customer</b>
      <span>{sale.service}</span>
    </div>
    <div>
      {businessDate(sale.createdAt)} · {time(sale.createdAt)} IST
      {name && <b>{name}</b>}
      {info?.address && <span>{info.address}</span>}
      {info?.phone && <span>{info.phone}</span>}
    </div>
  </div>
}

function InvoiceItems({ lines }: { lines: SaleLine[] }) {
  return <table>
    <thead><tr><th>Item description</th><th>Qty</th><th>Rate</th><th>Amount</th></tr></thead>
    <tbody>
      {lines.map(line => <tr key={line.productId + '/' + line.price}>
        <td>{line.name}</td>
        <td>{line.quantity}</td>
        <td>{money(line.price)}</td>
        <td>{money(line.quantity * line.price)}</td>
      </tr>)}
    </tbody>
  </table>
}

export function Invoice({ sale, sample }: Props) {
  const brand = sale.receiptInfo?.branding ?? defaultBranding
  return <article className="invoice" data-print-invoice={sample ? undefined : true} data-template={brand.template}
    style={appearance(brand)} aria-label={sample ? 'Invoice preview' : 'Demo invoice'}>
    <InvoiceHeading sale={sale} sample={sample}/>
    <Parties sale={sale}/>
    <InvoiceItems lines={sale.lines}/>
    <div className="invoice-end">
      <div><span>Paid in cash</span><strong>Total {money(sale.total)}</strong></div>
      <ReceiptFooter info={sale.receiptInfo}/>
    </div>
  </article>
}
