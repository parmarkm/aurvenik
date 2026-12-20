import type { SalesSummary } from '../../shared/contracts'
import { request } from '../request'

export const today = () => request<SalesSummary>('/api/sales/today')
