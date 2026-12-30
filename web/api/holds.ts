import type { KitchenTicket } from '../../shared/kitchen'
import type { AmendHold, Held, HoldInput } from '../../shared/holds'
import { request } from '../request'
import { inferenceTimeout } from './inferenceTimeout'

export const getTicket = (operationId: string) =>
  request<KitchenTicket>('/api/holds/' + encodeURIComponent(operationId) + '/ticket')
export const getHolds = () => request<Held[]>('/api/holds')
export const amendHold = (input: AmendHold) => request<Held>('/api/holds/amend', input)
export const saveHold = (input: HoldInput) => request<Held>('/api/holds', input)
export const discardHold = (operationId: string) => request('/api/holds/discard', { operationId })
type HoldAction = { action: 'hold' | 'resume' | 'discard' | 'ticket'; label: string }
export const reviewHold = (prompt: string) => request<HoldAction>(
  '/api/assistant/hold', { prompt }, 'POST', inferenceTimeout,
)
