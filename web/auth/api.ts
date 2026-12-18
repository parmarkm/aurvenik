import type { StaffIdentity, StaffSession } from '../../shared/staff'
import { request } from '../request'

export const setupOwner = (operationId: string, username: string, password: string) =>
  request<StaffSession>('/staff/setup', { operationId, username, password })

export const switchOptions = () => request<StaffIdentity[]>('/staff/switch-options')

export const switchAccount = (username: string, password: string) =>
  request<StaffSession>('/staff/switch', { username, password })
