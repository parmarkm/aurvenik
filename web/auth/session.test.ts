import { afterEach, expect, test, vi } from 'vitest'
import { request } from '../request'
import { reserve } from '../holds/useClaim'
import { selectStaffStorage, staffStorageKey } from '../staff-storage'

afterEach(() => {
  selectStaffStorage()
  vi.unstubAllGlobals()
})

test('protected reads and writes carry the current staff context, never the initial session probe', async () => {
  const recorded: Array<string | null> = []
  vi.stubGlobal('fetch', async (_url: string, options: RequestInit) => {
    recorded.push(new Headers(options.headers).get('X-Aurvenik-Session'))
    return Response.json({})
  })
  selectStaffStorage('owner', 'first')
  await request('/staff/session')
  await request('/staff/switch-options')
  await request('/staff/switch', {})
  selectStaffStorage('baker', 'second')
  await request('/api/batches')
  await request('/api/materials', {}, 'PUT')
  await request('/staff/sign-out', {})
  expect(recorded).toEqual([null, 'first', 'first', 'second', 'second', 'second'])
})

test('late replies cannot complete a checkout after a switch, even back to the original user', async () => {
  vi.stubGlobal('fetch', async () => Response.json({ paid: true }))
  selectStaffStorage('owner', 'first')
  const key = staffStorageKey('pending')
  const checkout = request('/api/checkout', {})
  selectStaffStorage('baker', 'second')
  expect(staffStorageKey('pending')).not.toEqual(key)
  selectStaffStorage('owner', 'third')
  expect(staffStorageKey('pending')).toBe(key)
  await expect(checkout).rejects.toMatchObject({ status: 401 })
})

test('expired access locks the counter while an incorrect switch password keeps the current user', async () => {
  const dispatchEvent = vi.fn()
  vi.stubGlobal('window', { dispatchEvent })
  selectStaffStorage('owner', 'first')
  vi.stubGlobal('fetch', async () => Response.json({ message: 'Try again.' }, { status: 403 }))
  await expect(request('/staff/switch', {})).rejects.toMatchObject({ status: 403 })
  expect(dispatchEvent).not.toHaveBeenCalled()
  vi.stubGlobal('fetch', async () => Response.json({}, { status: 401 }))
  await expect(request('/staff/switch-options')).rejects.toMatchObject({ status: 401 })
  expect(dispatchEvent).toHaveBeenCalledWith(expect.objectContaining({ type: 'aurvenik:sign-in-required' }))
})

test.each(['expired', 'forbidden', 'switched', 'lost'] as const)(
  'a %s payment claim cannot trigger an unclaim for another account',
  async outcome => {
    selectStaffStorage('owner', 'first')
    vi.stubGlobal('window', { dispatchEvent: vi.fn() })
    const fetch = vi.fn(async () => {
      if (outcome === 'expired' || outcome === 'forbidden') {
        return Response.json({}, { status: outcome === 'expired' ? 401 : 403 })
      }
      if (outcome === 'switched') selectStaffStorage('baker', 'second')
      throw new Error('Connection lost')
    })
    vi.stubGlobal('fetch', fetch)
    await reserve({ operationId: crypto.randomUUID(), service: 'Dine in', items: [{ productId: 'coffee', quantity: 1 }] })
    // The same staff member may still need to undo an unconfirmed claim.
    expect(fetch).toHaveBeenCalledTimes(outcome === 'lost' ? 2 : 1)
  },
)
