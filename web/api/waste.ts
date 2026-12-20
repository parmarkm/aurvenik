import type { WasteDecision, WasteInput, WasteLocation, WasteRecord } from '../../shared/waste'
import { request } from '../request'

export const reportWaste = (number: number, location: WasteLocation, input: WasteInput) =>
  request<WasteRecord>('/api/batches/' + number + '/waste/' + location, input, 'PUT')
export const decideWaste = (number: number, id: string, decision: WasteDecision) =>
  request<WasteRecord>('/api/batches/' + number + '/waste/' + id + '/decision', { decision }, 'PUT')
