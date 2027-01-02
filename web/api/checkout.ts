import type { CounterTotal, TotalQuery } from '../../shared/counterTotal'
import type { SaleReadiness } from '../../shared/readiness'
import type { CartClaim } from '../../shared/carts'
import type { HoldClaim } from '../../shared/holds'
import type { Checkout, Sale } from '../../shared/contracts'
import { request } from '../request'

export const reviewCounterTotal = (query: TotalQuery) => request<CounterTotal>('/api/checkout/total', query)
export const reviewSaleReadiness = ({ operationId, service, items, menuRevision, cartCommand }: Checkout, holdRevision?: number) =>
  request<SaleReadiness>('/api/checkout/readiness', { operationId, service, items, menuRevision, cartCommand, holdRevision })
export const checkBilling = ({ operationId, service, items, menuRevision, tender, claimId, cartCommand, reviewRef, member }: Checkout) =>
  request<{ ok: true }>('/api/checkout/validate', { operationId, service, items, menuRevision, tender, claimId, cartCommand, reviewRef, member })
export const checkout = (input: Checkout) => request<Sale>('/api/checkout', input)
export const claimPayment = (input: HoldClaim | CartClaim) =>
  request<{ seconds: number }>('cartCommand' in input ? '/api/carts/claim' : '/api/holds/claim', input)
export const releasePayment = (input: HoldClaim | CartClaim) =>
  'cartCommand' in input
    ? request<{ released: true }>('/api/carts/unclaim', input)
    : request<{ released: true }>('/api/holds/release', { operationId: input.operationId, claimId: input.claimId })
