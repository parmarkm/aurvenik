import { CircleCheck } from 'lucide-react'
import type { Sale, SaleLine } from '../../shared/contracts'
import { MemberSavings } from './MemberSavings'
import { businessDate, lineAmount, money, time, receiptNumber } from '../format'
import { inr } from '../rupee'
import { merchantName, ReceiptHeader, ReceiptFooter } from '../ReceiptBrand'
import { CounterIssuer, CounterLine, CounterTax, CounterTitle } from './CounterTax'
import { PaidTender } from '../tender/PaidTender'
import { appearance } from './appearance'

type BreakdownProps = { lines: SaleLine[]; total: number; fiscal?: Sale['fiscal']; membership?: Sale['membership'] }

export function Breakdown({ lines, total, fiscal, membership }: BreakdownProps) {
  const amount = fiscal || membership || lines.some(line => line.discount) ? inr : money
  return <div className="breakdown">
    {lines.map(line =>
      <div key={line.productId + '/' + line.price}>
        <span>{line.quantity} × {line.name}
          {line.quantity > 1 && <small className="unit-price">{amount(line.price)} each</small>}
          {!!line.discount && <small className="unit-price">Saved {amount(line.discount)}</small>}
          {fiscal && <CounterLine fiscal={fiscal} productId={line.productId}/>}
        </span>
        <b>{amount(lineAmount(line))}</b>
      </div>)}
    {membership && <MemberSavings member={membership}/>}
    {fiscal && <CounterTax fiscal={fiscal}/>}
    <div className="receipt-total"><b>Total</b><strong>{amount(total)}</strong></div>
  </div>
}

type Props = { sale: Omit<Sale, 'operationId'>; sample?: boolean }

function TicketHeader({ sale, sample }: Props) {
  const { receiptInfo: info, fiscal, service, createdAt } = sale
  const id = receiptNumber(sale.number)
  if (!fiscal) return <>
    <ReceiptHeader info={info}/>
    <p>Demo receipt {id} · {service}</p>
    <p>{createdAt && businessDate(createdAt)} · {time(createdAt)} IST</p>
  </>
  return <>
    <ReceiptHeader info={info && { ...info, address: '' }}/>
    <CounterIssuer fiscal={fiscal} merchant={merchantName(info)}/>
    <CounterTitle fiscal={fiscal} sample={sample}/>
    <p>{service}{!sample && ' · Receipt ' + id + ' · ' + time(createdAt) + ' IST'}</p>
  </>
}

export function ThermalReceipt({ sale, sample }: Props) {
  const brand = sale.receiptInfo?.branding
  return <div className="receipt receipt-slip" style={brand && appearance(brand)}
    data-print-ticket={sample ? undefined : true} aria-label={sample ? 'Receipt preview' : undefined}>
    <TicketHeader sale={sale} sample={sample}/>
    <Breakdown lines={sale.lines} total={sale.total} fiscal={sale.fiscal} membership={sale.membership}/>
    <div className="payment-status"><CircleCheck size={17}/><PaidTender tender={sale.tender} advance={sale.advance} total={sale.total}/></div>
    <ReceiptFooter info={sale.receiptInfo}/>
  </div>
}
