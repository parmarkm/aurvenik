import { afterEach, expect, it, vi } from 'vitest'
import { askAssistant, askSales, ReceiptLookupError } from '../server/assistant'
import type { Sale, SalesSummary } from '../shared/contracts'

const config = { model: 'default', catalog: 'info' as const, baseUrl: 'http://127.0.0.1:4000' }
const intent = { operation: 'sales.receipt.today' }
const figures = { day: '2026-12-13', total: 36850, count: 2 }
const first: Sale = {
  number: 1, operationId: 'private-first', createdAt: '2026-12-13T08:00:00Z', service: 'Dine in',
  lines: [{ productId: 'coffee', name: 'Old menu name', price: 12100, quantity: 2 }],
  total: 24200,
}
const last: Sale = {
  number: 3, operationId: 'private-last', createdAt: '2026-12-13T08:01:00Z', service: 'Takeaway',
  lines: [{ productId: 'coffee', name: 'New menu name', price: 12650, quantity: 1 }],
  total: 12650,
}
const summary: SalesSummary = { ...figures, sales: [first, last] }

function model(reply: object = intent) {
  const request = vi.fn<typeof fetch>()
  request.mockResolvedValueOnce(Response.json({ data: [{ model_name: 'default' }] }))
  const message = { content: JSON.stringify(reply) }
  request.mockResolvedValueOnce(Response.json({ choices: [{ message }] }))
  vi.stubGlobal('fetch', request)
  const readToday = vi.fn(async () => summary)
  return { request, readToday }
}

afterEach(() => vi.unstubAllGlobals())

it.each([
  ['Show receipt #0001', first],
  ['Print receipt 1', first],
  ['Reprint today’s bill number 0001 please!', first],
  ['Show the last order', last],
  ['Reprint the latest receipt', last],
  ['Give me order details for #3', last],
  ['What was the last completed sale?', last],
] as const)('looks up the stored snapshot for %s without modifying any sales', async (prompt, receipt) => {
  const { readToday, request } = model()
  const original = structuredClone(summary)
  await expect(askSales(prompt, readToday, config)).resolves.toStrictEqual({ ...figures, receipt })
  expect(readToday).toHaveBeenCalledExactlyOnceWith()
  expect(summary).toEqual(original)
  const body = String(request.mock.calls[1][1]?.body)
  expect(body).not.toMatch(/private-|menu name|12650|12100|36850/)
  expect(JSON.parse(body)).toMatchObject({
    model: 'default', messages: [{ role: 'system' }, { role: 'user', content: prompt }],
  })
})

it.each([
  ['Show invoice #0001', first],
  ['Show latest invoice', last],
  ['Print invoice 1', first],
  ['Reprint the latest A4 invoice', last],
] as const)('previews the saved sale as an invoice for %s', async (prompt, receipt) => {
  const { readToday, request } = model()
  const before = structuredClone(summary)
  const result = await askAssistant(prompt, readToday, config)
  expect(result).toStrictEqual({ ...figures, receipt, invoice: true })
  expect(readToday).toHaveBeenCalledExactlyOnceWith()
  expect(summary).toStrictEqual(before)
  expect(request).toHaveBeenCalledTimes(2)
  expect(String(request.mock.calls[1][1]?.body)).not.toMatch(/private-|menu name|12650|12100|36850/)
})

it.each([
  'Show invoice',
  'Print invoice #0',
  'Show invoice 1 or 3',
  'Show invoice 1 from yesterday',
  'Change invoice 1',
  'Print invoice 1 and refund it',
  'Create a new invoice 1',
  'Show receipt',
  'Print receipt #0',
  'Show receipt #-1',
  'Show receipt 3.5',
  'Show receipt 2147483648',
  'Reprint the last 2 orders',
  'Show the last receipt #0001',
  'Print receipt 1 or 3',
  'Show receipt #0001 from yesterday',
  'Print the latest receipt for 2026-11-10',
  'Show last Monday’s receipt 1',
  'Print receipt 1 and refund it',
  'Void order 3',
  'Add a sale 3',
  'Show the last draft order',
  'What are today’s sales?',
])('refuses an ungrounded or unsafe receipt classification for %s', async prompt => {
  const { readToday } = model()
  await expect(askSales(prompt, readToday, config)).rejects.toMatchObject({ statusCode: 422 })
  expect(readToday).not.toHaveBeenCalled()
})

it.each([{ number: 3 }, { receipt: last }, { invoice: true }, { print: true }, { query: 'select' }])(
  'rejects model-supplied receipt data %#', async extra => {
    const { readToday } = model({ ...intent, ...extra })
    await expect(askSales('Show receipt 1', readToday, config)).rejects.toMatchObject({ statusCode: 503 })
    expect(readToday).not.toHaveBeenCalled()
  },
)

it('reports a missing invoice without substituting an existing sale', async () => {
  const { readToday } = model()
  await expect(askAssistant('Show invoice 2', readToday, config)).rejects.toThrow('That invoice is missing')
})

it('does not answer a request for a receipt with a misclassified sales report', async () => {
  const { readToday } = model({ operation: 'sales.today' })
  await expect(askSales('Show receipt 1', readToday, config)).rejects.toMatchObject({ statusCode: 422 })
  expect(readToday).not.toHaveBeenCalled()
})

it('does not substitute another receipt or expose sales when a number is absent today', async () => {
  const { readToday } = model()
  await expect(askSales('Print receipt 2', readToday, config)).rejects.toBeInstanceOf(ReceiptLookupError)
})

it('shows a clear message when no one has checked out today', async () => {
  const { readToday } = model()
  readToday.mockResolvedValueOnce({ ...figures, sales: [], total: 0, count: 0 })
  await expect(askSales('Show the last order', readToday, config)).rejects.toThrow('No sales have been completed today.')
})
