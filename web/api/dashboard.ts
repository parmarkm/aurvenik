import type { DashboardData } from '../../shared/dashboard'
import { request } from '../request'

export const getDashboard = () => request<DashboardData>('/api/dashboard')
