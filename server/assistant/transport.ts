import { apiKeySchema, isLocalEndpoint } from '../../shared/settings'

type Failure = 'auth' | 'missing' | 'invalid' | 'unavailable'

export class ApiFailure extends Error {
  readonly statusCode = 503
  constructor(readonly kind: Failure, message: string) {
    super(message)
  }
}

async function validateResponse(result: Response) {
  if (result.ok) return
  await result.body?.cancel()
  if (result.status === 401 || result.status === 403) {
    throw new ApiFailure('auth', 'The API requires a valid key. Check AI settings.')
  }
  if (result.status === 404 || result.status === 405) {
    throw new ApiFailure('missing', 'This API route is unavailable. Check the server configuration.')
  }
  throw new ApiFailure('unavailable', 'The API could not complete the request. Check the server and try again.')
}

function headersFor(key?: string, body?: string) {
  const headers: Record<string, string> = {}
  if (body) headers['Content-Type'] = 'application/json'
  if (key) headers.Authorization = 'Bearer ' + apiKeySchema.parse(key)
  return headers
}

export async function requestJson(url: URL, key?: string, body?: string): Promise<unknown> {
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new ApiFailure('invalid', 'Use HTTP or HTTPS.')
  if (url.username || url.password || !isLocalEndpoint(url.origin)) {
    throw new ApiFailure('invalid', 'Use a local API address.')
  }
  try {
    const result = await fetch(url, {
      method: body ? 'POST' : 'GET', headers: headersFor(key, body), body,
      redirect: 'error', signal: AbortSignal.timeout(body ? 45_000 : 5_000),
    })
    await validateResponse(result)
    return await result.json()
  } catch (error) {
    if (error instanceof ApiFailure) throw error
    if (error instanceof SyntaxError) throw new ApiFailure('invalid', 'The API returned an invalid response.')
    if (error instanceof Error && error.name === 'TimeoutError') {
      throw new ApiFailure('unavailable', 'The API timed out. Check the server and try again.')
    }
    throw new ApiFailure('unavailable', 'Couldn’t reach the API. Check the URL and port.')
  }
}
