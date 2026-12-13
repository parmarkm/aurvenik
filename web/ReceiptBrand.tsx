import { logoUrl } from './branding/logos'
import type { ReceiptInfo } from '../shared/settings'

type Props = { info?: ReceiptInfo }

export function ReceiptHeader({info}: Props) {
  const logo = info?.branding?.secondaryLogo ?? 'aurvenik'
  return <div className="receipt-brand">
    {logo !== 'none' && <img src={logoUrl(logo)} alt="Secondary logo"
      className={logo !== 'aurvenik' ? 'business-logo' : undefined}/>}
    <h3>{info?.businessName ?? 'Aurvenik'}</h3>
    {info?.address && <p>{info.address}</p>}
    {info?.phone && <p>{info.phone}</p>}
  </div>
}

export function ReceiptFooter({info}: Props) {
  return info?.footer ? <p className="receipt-footer">{info.footer}</p> : null
}
