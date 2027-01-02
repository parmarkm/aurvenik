import { defaultBranding } from '../../shared/branding'
import type { Sale } from '../../shared/contracts'
import { MemberSavings } from './MemberSavings'
import { businessDate, lineAmount, money, receiptNumber, time } from '../format'
import { inr } from '../rupee'
import { PaidTender } from '../tender/PaidTender'
import { merchantName, ReceiptFooter } from '../ReceiptBrand'
import { appearance } from './appearance'
import { CounterIssuer, CounterLine, CounterTax, CounterTitle } from './CounterTax'
import { logoUrl } from './logos'
import './invoice.css'

type Props = { sale: Omit<Sale, 'operationId'>; sample?: boolean }

function InvoiceHeading({ sale, sample }: Props) {
  const id = sale.receiptInfo?.branding?.primaryLogo ?? defaultBranding.primaryLogo
  return <div className="invoice-heading">
    {id !== 'none' && <img src={logoUrl(id)} alt="Primary logo" data-logo={id === 'aurvenik' ? 'icon' : 'wide'}/>}
    {sale.fiscal ? <CounterTitle fiscal={sale.fiscal} sample={sample}/> : <div>
      <strong>INVOICE</strong>
      <span>{sample ? 'Preview' : 'Demo'} · {receiptNumber(sale.number)}</span>
    </div>}
  </div>
}

function Parties({ sale, sample }: Props) {
  const { receiptInfo: info, fiscal } = sale
  const name = merchantName(info)
  return <div className="invoice-details">
    <div>
      Bill to
      <b>{sale.membership ? 'ARK member' : 'Walk-in customer'}</b>
      <span>{sale.service}</span>
      {fiscal && !sample && <span>Receipt {receiptNumber(sale.number)} · {time(sale.createdAt)} IST</span>}
    </div>
    <div>
      {!fiscal && <span>{businessDate(sale.createdAt)} · {time(sale.createdAt)} IST</span>}
      {name && <b>{name}</b>}
      {fiscal ? <CounterIssuer fiscal={fiscal} merchant={name}/> : info?.address && <span>{info.address}</span>}
      {info?.phone && <span>{info.phone}</span>}
    </div>
  </div>
}

function InvoiceItems({ sale: { lines, fiscal, membership } }: Props) {
  const amount = fiscal || membership ? inr : money
  return <table>
    <thead><tr><th>Item description</th><th>Qty</th><th>Rate</th><th>Amount</th></tr></thead>
    <tbody>
      {lines.map(line => <tr key={line.productId + '/' + line.price}>
        <td>{line.name}{!!line.discount && <small className="counter-line">Saved {amount(line.discount)}</small>}
          {fiscal && <CounterLine fiscal={fiscal} productId={line.productId}/>}</td>
        <td>{line.quantity}</td>
        <td>{amount(line.price)}</td>
        <td>{amount(lineAmount(line))}</td>
      </tr>)}
    </tbody>
  </table>
}

export function Invoice({ sale, sample }: Props) {
  const brand = sale.receiptInfo?.branding ?? defaultBranding
  const total = sale.fiscal || sale.membership ? inr(sale.total) : money(sale.total)
  const label = sale.fiscal?.kind === 'supply' ? 'Bill of supply' : sale.fiscal ? 'Tax invoice' : 'Demo invoice'
  return <article className="invoice" data-print-invoice={sample ? undefined : true} data-template={brand.template}
    style={appearance(brand)} aria-label={sample ? 'Invoice preview' : label}>
    <InvoiceHeading sale={sale} sample={sample}/>
    <Parties sale={sale} sample={sample}/>
    <InvoiceItems sale={sale}/>
    <div className="invoice-end">
      {sale.membership && <MemberSavings member={sale.membership}/>}
      {sale.fiscal && <CounterTax fiscal={sale.fiscal}/>}
      <div><PaidTender tender={sale.tender} advance={sale.advance} total={sale.total}/><strong>Total {total}</strong></div>
      <ReceiptFooter info={sale.receiptInfo}/>
    </div>
  </article>
}
