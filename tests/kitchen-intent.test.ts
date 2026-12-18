import { afterEach, beforeEach, expect, it, onTestFinished, vi } from 'vitest'
import { buildSignedInApp as buildApp } from './fixture-app'
import { askAssistant } from '../server/assistant'
import { proposeHold } from '../server/assistant/hold'
import { BasketError } from '../shared/basket'
import { counterFixture } from './menu-fixture'

const config = { baseUrl: 'http://127.0.0.1:4000', catalog: 'info', model: 'default' } as const
const request = vi.fn<typeof fetch>()
const readToday = vi.fn()
const ticket = { action: 'ticket', label: 'Table 4' }
const prompt = 'Print kitchen ticket for Table 4'

beforeEach(() => vi.stubGlobal('fetch', request))
afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetAllMocks()
})

function answer(reply: object) {
  const message = { content: JSON.stringify(reply) }
  request.mockResolvedValueOnce(Response.json({ data: [{ model_name: 'default' }] }))
  request.mockResolvedValueOnce(Response.json({ choices: [{ message }] }))
}

it.each([
  prompt,
  'Show kitchen ticket for Table 4',
  'Reprint KOT for Table 4',
  'Please show the KOT for Table 4.',
  'Print KOT for Table 4',
  'Reprint the kitchen ticket for Table 4',
])('routes %s to holds and returns a preview only', async text => {
  answer({ operation: 'hold' })
  await expect(askAssistant(text, readToday, config)).resolves.toStrictEqual({ task: 'hold' })
  expect(request).toHaveBeenCalledTimes(2)
  answer(ticket)
  await expect(proposeHold(text, config)).resolves.toStrictEqual(ticket)
  expect(request).toHaveBeenCalledTimes(4)
  expect(readToday).not.toHaveBeenCalled()
})

it('retains the cashier’s spelling, accents, punctuation and leading zeros', async () => {
  const label = 'Café Terrace #004'
  const text = 'Please show KOT for ' + label
  answer({ ...ticket, label: label.toLowerCase() })
  await expect(proposeHold(text, config)).resolves.toStrictEqual({ ...ticket, label })
})

it.each([
  'Print KOT',
  'Show kitchen ticket for',
  'Do not print KOT for Table 4',
  'Reprint KOT for Table 4 and Table 5',
  'Show KOT for Table 4, Table 5',
  'Print kitchen ticket for Table 4 plus one tea',
  'Show KOT for Table 4 then resume Table 4',
  'Print kitchen ticket for Table 4 cash',
  'Print kitchen ticket for Table 4 paid',
  'Print kitchen ticket for Table 4 ₹120',
  'Print kitchen ticket for Table 4; collect payment',
  'Reprint KOT for Table 4 2 copies',
  'Print KOT for Table 4 reprint KOT for Table 5',
  'Show KOT for Table 4\npay',
  'Print KOT for ' + 'x'.repeat(41),
])('rejects an incomplete or mixed ticket request before inference for %s', async text => {
  await expect(askAssistant(text, readToday, config)).rejects.toMatchObject({ statusCode: 422 })
  await expect(proposeHold(text, config)).rejects.toThrow(BasketError)
  expect(request).not.toHaveBeenCalled()
  expect(readToday).not.toHaveBeenCalled()
})

it.each(['sales.receipt.today', 'sales.today', 'sales.products.today', 'order', 'batch', 'recipe', 'menu'])(
  'refuses a kitchen ticket misclassified as %s', async operation => {
    answer({ operation })
    await expect(askAssistant(prompt, readToday, config)).rejects.toMatchObject({ statusCode: 422 })
    expect(readToday).not.toHaveBeenCalled()
  },
)

it.each([
  { ...ticket, label: '4' },
  { ...ticket, label: 'Table 04' },
  { ...ticket, label: 'Table 5' },
  { ...ticket, action: 'discard' },
  { ...ticket, action: 'resume' },
  { ...ticket, action: 'hold' },
  { ...ticket, action: 'print' },
  { ...ticket, print: true },
  { ...ticket, copies: 2 },
  { ...ticket, operationId: 'invented' },
])('rejects a changed label or action and invented model arguments %#', async reply => {
  answer(reply)
  await expect(proposeHold(prompt, config)).rejects.toThrow(BasketError)
})

it('cannot turn an explicit resume request into a ticket request', async () => {
  answer(ticket)
  await expect(proposeHold('Resume Table 4', config)).rejects.toThrow(BasketError)
})

it('leaves every held order and payment claim untouched through the API', async () => {
  const fixture = counterFixture()
  const store = { ...fixture, checkout: vi.fn(), today: readToday, settings: { read: async () => ({}), write: vi.fn() } }
  const app = buildApp(store, config)
  onTestFinished(async () => { await app.close() })
  for (let retry = 0; retry < 2; retry++) {
    answer(ticket)
    const result = await app.inject({ method: 'POST', url: '/api/assistant/hold', payload: { prompt } })
    expect(result.statusCode).toBe(200)
    expect(result.json()).toStrictEqual(ticket)
  }
  for (const method of [...Object.values(store.holds), store.checkout, readToday]) {
    expect(method).not.toHaveBeenCalled()
  }
})
