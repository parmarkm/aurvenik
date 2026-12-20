import type { BatchLabelJob, LabelRequest } from '../../shared/batchLabel'
import type { ProductionScheduleInput } from '../../shared/productionSchedule'
import type { BatchBook, BatchPlan, BatchInput, BatchOutputInput } from '../../shared/batches'
import { request } from '../request'
import { inferenceTimeout } from './inferenceTimeout'

export const requestBatchLabel = (number: number, input: LabelRequest) =>
  request<BatchLabelJob>('/api/batches/' + number + '/label', input, 'PUT')
export const getBatches = () => request<BatchBook>('/api/batches')
export const saveBatchOutput = (number: number, input: BatchOutputInput) =>
  request<BatchPlan>('/api/batches/' + number + '/output', input, 'PUT')
export const saveBatch = (input: BatchInput) => request<BatchPlan>('/api/batches', input, 'PUT')
export const reviewBatch = (prompt: string) =>
  request<Omit<BatchInput, 'operationId'>>('/api/assistant/batch', { prompt }, 'POST', inferenceTimeout)
export const saveProductionSchedule = (number: number, input: ProductionScheduleInput) =>
  request<BatchPlan>('/api/batches/' + number + '/production', input, 'PUT')
