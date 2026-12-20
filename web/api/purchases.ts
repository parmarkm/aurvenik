import type { PurchaseInput } from '../../shared/purchases'
import type { BatchPlan } from '../../shared/batches'
import { request } from '../request'

export const receivePurchase = (input: PurchaseInput) => request<BatchPlan>('/api/purchases', input, 'PUT')
