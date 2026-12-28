import type { CartClaim } from '../../shared/carts'
import type { HoldClaim } from '../../shared/holds'
import type { Checkout, Sale } from '../../shared/contracts'
import { request } from '../request'

export const checkBilling = ({ operationId, service, items, menuRevision, tender }: Checkout) =>
  request<{ ok: true }>('/api/checkout/validate', { operationId, service, items, menuRevision, tender })
export const checkout = (input: Checkout) => request<Sale>('/api/checkout', input)
export const claimPayment = (input: HoldClaim | CartClaim) =>
  request<{ seconds: number }>('cartCommand' in input ? '/api/carts/claim' : '/api/holds/claim', input)
export const releasePayment = (input: HoldClaim | CartClaim) =>
  request<{ released: true }>('cartCommand' in input ? '/api/carts/unclaim' : '/api/holds/release', input)
