import { logoUrl } from './branding/logos'
import { defaultSettings, type ReceiptInfo } from '../shared/settings'

type Props = { info?: ReceiptInfo }

// Keep the software placeholder out of the merchant heading.
export function merchantName(info?: ReceiptInfo) {
  return info?.businessName === defaultSettings.general.businessName ? undefined : info?.businessName
}

export function ReceiptHeader({info}: Props) {
  const name = merchantName(info)
  const logo = info?.branding?.secondaryLogo ?? 'aurvenik'
  return <div className="receipt-brand">
    {logo !== 'none' && <img src={logoUrl(logo)} alt="Secondary logo"
      className={logo !== 'aurvenik' ? 'business-logo' : undefined}/>}
    {name && <h3>{name}</h3>}
    {info?.address && <p>{info.address}</p>}
    {info?.phone && <p>{info.phone}</p>}
  </div>
}

export function ReceiptFooter({info}: Props) {
  return <footer className="receipt-footer">
    {info?.footer && <span>{info.footer}</span>}
    <small className="product-credit">Aurvenik by Auregrain</small>
  </footer>
}
