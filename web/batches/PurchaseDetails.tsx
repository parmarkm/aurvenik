import type { PurchaseInput } from '../../shared/purchases'
import { Photo } from '../Photo'
import { displayDate } from './model'

type Details = Pick<PurchaseInput, 'productId' | 'lot' | 'quantity' | 'manufactured' | 'expiry'>

export function PurchaseDetails({ name, barcode, input }: { name: string; barcode?: string; input: Details }) {
  const { productId, lot, quantity, manufactured, expiry } = input
  return <div className="batch-details">
    <div className="batch-product">
      <Photo id={productId} name={name}/>
      <div><h3>{name}</h3>{barcode && <p>Product barcode · {barcode}</p>}</div>
    </div>
    <div className="batch-dates">
      <div>Manufacture<strong>{displayDate(manufactured)}</strong></div>
      <div>Expiry<strong>{displayDate(expiry)}</strong></div>
    </div>
    <p>Supplier lot · <b>{lot}</b></p>
    <p>Outlet quantity · <b>{quantity} {quantity === 1 ? 'unit' : 'units'}</b></p>
  </div>
}
