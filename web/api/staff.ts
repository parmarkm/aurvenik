import type { Directory, DirectoryInput } from '../../shared/directory'
import type { StaffSession } from '../../shared/staff'
import { request } from '../request'

export const getDirectory = () => request<Directory & { managedExternally: boolean }>('/api/staff')
export const saveAccount = (input: DirectoryInput) => request<Directory>('/api/staff', input, 'PUT')
export const staffSession = () => request<StaffSession>('/staff/session')
export const staffSignIn = (username: string, password: string) =>
  request<StaffSession>('/staff/sign-in', { username, password })
export const staffSignOut = () => request<StaffSession>('/staff/sign-out', {})
