export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
  }
}

export async function request<T>(url: string, body?: unknown, method = 'POST', timeout = 20_000): Promise<T> {
  const response = await fetch(url, {
    cache: 'no-store',
    signal: AbortSignal.timeout(timeout),
    ...(body && typeof body === 'object' ? {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    } : {}),
  })
  const data = await response.json()
  if (response.status === 401 && url.startsWith('/api/')) window.dispatchEvent(new Event('aurvenik:sign-in-required'))
  if (!response.ok) throw new ApiError(data.message || 'Please try again.', response.status)
  return data
}
