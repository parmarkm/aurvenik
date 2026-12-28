import type { Sale } from '../../shared/contracts'
import type { SandboxUpiDecision, SandboxUpiStart, SandboxUpiView } from '../../shared/upiSandbox'
import { request } from '../request'

const path = '/api/upi-sandbox'
const owner = '/api/settings/upi-sandbox'

export const available = () => request<{ enabled: boolean }>(path)
export const begin = (command: SandboxUpiStart) => request<SandboxUpiView>(path, command)
export const status = (id: string) => request<SandboxUpiView>(path + '/' + id)
export const cancel = (id: string) => request<SandboxUpiView>(path + '/' + id + '/cancel', {})
export const finish = (id: string) => request<Sale>(path + '/' + id + '/finish', {})
export const list = (id?: string) => request<SandboxUpiView[]>(id ? owner + '?id=' + encodeURIComponent(id) : owner)
export const simulate = (decision: SandboxUpiDecision) => request<SandboxUpiView>(owner, decision, 'PUT')
