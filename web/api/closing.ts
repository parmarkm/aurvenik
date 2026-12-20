import type { ClosingInput, ClosingRecord, ClosingSettings, ClosingView } from '../../shared/closing'
import { request } from '../request'

export const getClosing = (period: 'current' | 'previous', day?: string) =>
  request<ClosingView>('/api/closing?' + new URLSearchParams(day ? { day } : { period }))
export const submitClosing = (input: ClosingInput) => request<ClosingRecord>('/api/closing/submit', input, 'PUT')
export const signClosing = (day: string, id: string) => request<ClosingRecord>('/api/closing/sign', { day, id }, 'PUT')
export const putClosingSettings = (settings: ClosingSettings) =>
  request<ClosingSettings>('/api/closing/settings', settings, 'PUT')
