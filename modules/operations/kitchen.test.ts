import { expect, onTestFinished, test, vi } from 'vitest'
import { checkRoute } from '../../server/assistant/promptAccess'
import { kitchenPrompt } from '../../shared/kitchen/prompt'
import { localOperation } from '../../shared/operations'
import { assistantLibrary } from '../../shared/promptExamples'
import { staffRoles } from '../../shared/staff'
import { buildSignedInApp } from '../../tests/fixture-app'
import { counterFixture } from '../../tests/menu-fixture'

const kitchen = ['admin', 'executive-chef', 'chef']
const counter = ['admin', 'cashier', 'cafe']
const both = [...new Set([...kitchen, ...counter])]
const prompts: [string, string, string[], string][] = [
  ['Show kitchen queue', 'queue', both, 'read'],
  ['Show kitchen ticket 12', 'ticket', both, 'read'],
  ['Start preparing kitchen ticket 12', 'start', kitchen, 'review'],
  ['Mark kitchen ticket 12 ready', 'ready', kitchen, 'review'],
  ['Hand off kitchen ticket 12', 'handoff', counter, 'review'],
]
const blocked = { blocked: true, materialReceipt: false, productReceipt: false, dispatch: false, review: [] }

test.each(prompts)('OB-02F · offline list and assistant enforce role and assignment for %s', (text, action, roles, policy) => {
  expect(kitchenPrompt(text)).toEqual(action === 'queue' ? { action } : { action, ticket: 12 })
  expect(localOperation(text)).toMatchObject({ id: 'kitchen.' + action, task: 'dashboard', policy })
  for (const path of ['/order', '/menu', '/hold', '/recipe', '/batch']) {
    expect(checkRoute(path, text, 'admin')).toEqual({ invalid: true })
  }
  for (const role of staffRoles) {
    const visible = assistantLibrary(role, 0, false).some(group => group.rows.some(row => row.text === text))
    expect(visible).toBe(roles.includes(role))
    if (visible) expect(checkRoute('', text, role)).toEqual({ destination: 'dashboard' })
    else expect(() => checkRoute('', text, role)).toThrow(/account/)
    expect(() => checkRoute('', text, role, blocked)).toThrow(/account/)
  }
})

test('OB-02F · printed numbers and existing cancellation and print requests stay distinct', () => {
  expect(kitchenPrompt('Please mark ticket #0012 as ready.')).toEqual({ action: 'ready', ticket: 12 })
  expect(kitchenPrompt('Hand off kitchen ticket 2147483647')).toEqual({ action: 'handoff', ticket: 2147483647 })
  expect(localOperation('Show kitchen cancellation for ticket 12')).toMatchObject({ id: 'counter.cancellation' })
  expect(checkRoute('', 'Print kitchen ticket for Table 4', 'cashier')).toEqual({})
})

test.each([
  'Show kitchen queue and accept payment', 'Mark kitchen ticket 0 ready', 'Start preparing kitchen ticket',
  'Hand off ticket 2147483648', 'Mark ticket -1 ready', 'Mark ticket 12 ready and hand off ticket 12',
  'Confirm handoff', 'Hand off kitchen ticket for Fictional Customer', 'Hand\u200boff ticket 12',
  'Show kitchen ticket 12 then print', 'Start preparing ticket #3.5', 'Show the kitchen ticket',
])('OB-02F · private, incomplete or mixed requests stay off all proposal endpoints · %s', text => {
  expect(kitchenPrompt(text)).toBeUndefined()
  expect(localOperation(text)).toBeUndefined()
  for (const path of ['', '/order', '/menu', '/hold', '/recipe', '/batch']) {
    expect(checkRoute(path, text, 'admin')).toEqual({ invalid: true })
  }
})

test('OB-02F · prompts return only a destination without calling the provider or changing a ticket', async () => {
  const provider = vi.fn()
  const settings = { read: async () => ({}), write: vi.fn() }
  const fixture = counterFixture()
  const kitchen = { queue: vi.fn(), ticket: vi.fn(), confirm: vi.fn() }
  const holds = { ...fixture.holds, kitchen }
  const store = { ...fixture, holds, settings, checkout: vi.fn(), today: vi.fn() }
  const app = buildSignedInApp(store, { baseUrl: 'http://127.0.0.1:1', model: 'default' })
  onTestFinished(async () => { vi.unstubAllGlobals(); await app.close() })
  vi.stubGlobal('fetch', provider)
  for (const [prompt] of prompts) {
    const response = await app.inject({ method: 'POST', url: '/api/assistant', payload: { prompt } })
    expect(response.json()).toEqual({ task: 'dashboard' })
  }
  const calls = [provider, ...Object.values(kitchen), ...Object.values(fixture.holds), store.checkout, store.today]
  for (const call of calls) expect(call).not.toHaveBeenCalled()
})
