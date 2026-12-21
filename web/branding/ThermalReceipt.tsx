import { CircleCheck } from 'lucide-react'
import type { Sale, SaleLine } from '../../shared/contracts'
import { businessDate, money, time, receiptNumber } from '../format'
import { ReceiptHeader, ReceiptFooter } from '../ReceiptBrand'
import { appearance } from './appearance'

export function Breakdown({ lines, total }: { lines: SaleLine[]; total: number }) {
  return <div className="breakdown">
    {lines.map(line =>
      <div key={line.productId + '/' + line.price}>
        <span>{line.quantity} × {line.name}
          {line.quantity > 1 && <small className="unit-price">{money(line.price)} each</small>}
        </span>
        <b>{money(line.quantity * line.price)}</b>
      </div>)}
    <div className="receipt-total"><b>Total</b><strong>{money(total)}</strong></div>
  </div>
}

type Props = { sale: Omit<Sale, 'operationId'>; sample?: boolean }

export function ThermalReceipt({ sale, sample }: Props) {
  const id = receiptNumber(sale.number)
  const brand = sale.receiptInfo?.branding
  return <div className="receipt receipt-slip" style={brand && appearance(brand)}
    data-print-ticket={sample ? undefined : true} aria-label={sample ? 'Receipt preview' : undefined}>
    <ReceiptHeader info={sale.receiptInfo}/>
    <p>Demo receipt {id} · {sale.service}</p>
    <p>{sale.createdAt && businessDate(sale.createdAt)} · {time(sale.createdAt)} IST</p>
    <Breakdown lines={sale.lines} total={sale.total}/>
    <div className="payment-status"><CircleCheck size={17}/> Paid in cash</div>
    <ReceiptFooter info={sale.receiptInfo}/>
  </div>
}
