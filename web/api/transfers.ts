import type { Replenishment, ReplenishmentInput } from '../../shared/replenishment'
import type { BatchPlan, OutletReceiptInput } from '../../shared/batches'
import { request } from '../request'

export const requestReplenishment = (number: number, input: ReplenishmentInput) =>
  request<Replenishment>('/api/batches/' + number + '/replenishments', input, 'PUT')
export const cancelReplenishment = (number: number, operationId: string) =>
  request<Replenishment>('/api/batches/' + number + '/replenishments/cancel', { operationId }, 'PUT')
export const dispatchBatch = (number: number, input: OutletReceiptInput) =>
  request<BatchPlan>('/api/batches/' + number + '/dispatches', input, 'PUT')
export const receiveBatch = (number: number, receipt: OutletReceiptInput) =>
  request<BatchPlan>('/api/batches/' + number + '/receipts', receipt, 'PUT')
