import type { ApiCheck, ApiProbe, ModelCheck, Settings, Section } from '../../shared/settings'
import { request } from '../request'
import { inferenceTimeout } from './inferenceTimeout'

export const uploadLogo = (data: string) => request<{ id: string }>('/api/branding/logos', { data })
export const settings = () => request<Settings>('/api/settings')
export function saveSettings<K extends Section>(section: K, value: Settings[K], apiKey?: string) {
  const body = section === 'ai' && apiKey ? { ...value, apiKey } : value
  return request<Settings>('/api/settings/' + section, body, 'PUT', section === 'ai' ? inferenceTimeout : 20_000)
}

export const checkApi = (input: ApiProbe) =>
  request<ApiCheck>('/api/settings/ai/test', input, 'POST', 35_000)
export const testModel = (input: ApiProbe) =>
  request<ModelCheck>('/api/settings/ai/test-model', input, 'POST', inferenceTimeout)
