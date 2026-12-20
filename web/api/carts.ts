import type { RecoverableCart, RecoverCart, ReleaseCart } from '../../shared/carts'
import type { BatchAllocation, StockChange } from '../../shared/stock'
import type { Basket } from '../../shared/basket'
import { request } from '../request'
import { inferenceTimeout } from './inferenceTimeout'

export const getCarts = () => request<RecoverableCart[]>('/api/carts')
export const recoverCart = (input: RecoverCart) => request<RecoverableCart>('/api/carts/recover', input)
export const releaseCart = (input: ReleaseCart) => request<{ orderId: string; command: string }>('/api/carts/release', input)
export const reserveStock = (input: StockChange) =>
  request<{ command: string; allocation: BatchAllocation[] }>('/api/stock/reservation', input, 'PUT')
export const reviewOrder = (prompt: string, basket: Basket, revision: number) =>
  request<Basket>('/api/assistant/order', { prompt, basket, revision }, 'POST', inferenceTimeout)
