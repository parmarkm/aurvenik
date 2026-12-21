import { staffContext } from './staff-storage'

export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly issue?: 'customer' | 'delivery') {
    super(message)
  }
}

function protectedRequest(url: string) {
  return url.startsWith('/api/') || ['/staff/switch', '/staff/switch-options', '/staff/sign-out'].includes(url)
}

export async function request<T>(url: string, body?: unknown, method = 'POST', timeout = 20_000): Promise<T> {
  const context = staffContext()
  const headers = new Headers()
  if (context && protectedRequest(url)) headers.set('X-Aurvenik-Session', context)
  const sending = !!body && typeof body === 'object'
  if (sending) headers.set('Content-Type', 'application/json')
  const response = await fetch(url, {
    cache: 'no-store', headers,
    signal: AbortSignal.timeout(timeout),
    ...(sending ? { method, body: JSON.stringify(body) } : {}),
  })
  const data = await response.json()
  // A late reply must never complete a pending operation for the next account.
  if (context !== staffContext()) throw new ApiError('The active account changed.', 401)
  if (response.status === 401 && protectedRequest(url)) {
    window.dispatchEvent(new Event('aurvenik:sign-in-required'))
  }
  if (!response.ok) throw new ApiError(data.message || 'Please try again.', response.status, data.issue)
  return data
}
