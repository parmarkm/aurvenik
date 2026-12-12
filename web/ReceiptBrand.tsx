import type { ReceiptInfo } from '../shared/settings'

type Props = { info?: ReceiptInfo }

export function ReceiptHeader({info}: Props) {
  return <div className="receipt-brand">
    <img src="/brand.svg" alt=""/>
    <h3>{info?.businessName ?? 'Aurvenik'}</h3>
    {info?.address && <p>{info.address}</p>}
    {info?.phone && <p>{info.phone}</p>}
  </div>
}

export function ReceiptFooter({info}: Props) {
  return info?.footer ? <p className="receipt-footer">{info.footer}</p> : null
}
