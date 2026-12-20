import type { ShortageDecision, ShortageReport } from '../../shared/shortages'
import { request } from '../request'

export const getShortages = () => request<ShortageReport[]>('/api/closing/shortages')
export const decideShortage = (input: ShortageDecision) =>
  request<ShortageReport>('/api/closing/shortages', input, 'PUT')
