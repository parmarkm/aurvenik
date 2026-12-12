import type { Checkout, DailyTotal, Sale, SalesSummary } from '../shared/contracts'
import type { Settings, Section } from '../shared/settings'

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
  }
}

async function request<T>(url: string, body?: unknown, method = 'POST'): Promise<T> {
  const response = await fetch(url, {
    cache: 'no-store',
    signal: AbortSignal.timeout(20_000),
    ...(body && typeof body === 'object' ? {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    } : {}),
  })
  const data = await response.json()
  if (!response.ok) throw new ApiError(data.message || 'Please try again.', response.status)
  return data
}

export const checkout = (input: Checkout) => request<Sale>('/api/checkout', input)
export const today = () => request<SalesSummary>('/api/sales/today')
export const status = () => request<{assistant: boolean}>('/api/status')
export const ask = (prompt: string) => request<DailyTotal>('/api/assistant', { prompt })
export const settings = () => request<Settings>('/api/settings')
export const saveSettings = <K extends Section>(section: K, value: Settings[K]) =>
  request<Settings>('/api/settings/' + section, value, 'PUT')
export const testOllama = (baseUrl: string) =>
  request<{ models: string[] }>('/api/settings/ai/test', { baseUrl })
