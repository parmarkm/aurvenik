import { afterEach, expect, it, vi } from 'vitest'
import { askAssistant, askSales, checkSalesIntent } from '../server/assistant'
import type { Sale } from '../shared/contracts'
import type { AssistantTask } from '../shared/tasks'

const config = { baseUrl: 'http://127.0.0.1:4000', model: 'default', catalog: 'info', requiresKey: true } as const
const key = 'demo-key'
const day = { day: '2026-02-06', count: 1, total: 6200 }
const sale: Sale = {
  operationId: 'private-id', number: 2, service: 'Takeaway', total: 6200, createdAt: '2026-02-06T12:00:00Z',
  lines: [{ productId: 'private-item', name: 'Test bun', quantity: 2, price: 3100 }],
}

function model(operation: string, extra: object = {}) {
  const message = { content: JSON.stringify({ operation, ...extra }) }
  const request = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json({ data: [{ model_name: 'default' }] }))
    .mockResolvedValueOnce(Response.json({ choices: [{ message }] }))
  vi.stubGlobal('fetch', request)
  const readToday = vi.fn(async () => ({ ...day, sales: [sale] }))
  return { request, readToday, ask: (prompt: string) => askAssistant(prompt, readToday, config, key) }
}

afterEach(() => vi.unstubAllGlobals())

const tasks: [string, AssistantTask][] = [
  ["Use the Nu'Ark preset", 'branding'],
  ['Set invoice accent to #A7B89A', 'branding'],
  ['Set print font to DejaVu Sans', 'branding'],
  ['Use the minimal invoice layout', 'branding'],
  ['Add a cappuccino', 'order'],
  ['Two cappuccinos and one sourdough loaf, takeaway', 'order'],
  ['Make that one cappuccino', 'order'],
  ['Remove the bread', 'order'],
  ['Change to dine-in', 'order'],
  ['Clear the order', 'order'],
  ['Add barcode 00123456', 'order'],
  ['Add 2 of barcode 00123456', 'order'],
  ['Set Cappuccino to ₹130', 'menu'],
  ['Assign barcode 00123456 to Cappuccino', 'menu'],
  ['Remove barcode from Cappuccino', 'menu'],
  ['Add Mango Tart in Desserts for ₹95.50', 'menu'],
  ['Hold this order as Table 4', 'hold'],
  ['Resume Table 4', 'hold'],
  ['Discard Table 4', 'hold'],
  ['Change pineapple cake recipe, change egg qty from 250g to 300g', 'recipe'],
  ['Generate ingredients for a Butter Croissant recipe', 'recipe'],
  ['Set egg from 250g to 300g in Pineapple Cake', 'recipe'],
  ['Print batch plan #0001', 'batch'],
  ['Show plan P000001', 'batch'],
  ['Plan 10 Sourdough Loaf packets, made today, expires in 7 days', 'batch'],
  ['Generate a new batch of 10 bread packets, mfg today, exp +7 days, generate barcode and ingredients details', 'batch'],
]

it.each(tasks)('returns only the destination for %s', async (prompt, task) => {
  const { request, ask, readToday } = model(task)
  await expect(ask(prompt)).resolves.toStrictEqual({ task })
  expect(readToday).not.toHaveBeenCalled()
  expect(request).toHaveBeenCalledTimes(2)
  const [, chat] = request.mock.calls[1]
  expect(new Headers(chat?.headers).get('Authorization')).toBe('Bearer ' + key)
  expect(JSON.parse(String(chat?.body))).toMatchObject({
    model: 'default', messages: [{ role: 'system' }, { role: 'user', content: prompt }],
  })
})

it.each(tasks)('protects sales from a misclassified edit for %s', async prompt => {
  const { ask, readToday } = model('sales.today')
  await expect(ask(prompt)).rejects.toMatchObject({ statusCode: 422 })
  expect(readToday).not.toHaveBeenCalled()
})

it.each([
  ['How much did we sell today?', 'sales.today', day],
  ['Aaj kitni sale hui?', 'sales.today', day],
  ['How many orders did we complete today?', 'sales.today', day],
  ['Print receipt #0002', 'sales.receipt.today', { ...day, receipt: sale }],
  ['Rank products by quantity today', 'sales.products.today', {
    ...day, products: [{ productId: 'private-item', name: 'Test bun', orders: 1, quantity: 2, total: 6200 }],
  }],
] as const)('reads %s via one classification and one local lookup', async (prompt, intent, expected) => {
  const { ask, request, readToday } = model(intent)
  await expect(ask(prompt)).resolves.toStrictEqual(expected)
  expect(readToday).toHaveBeenCalledExactlyOnceWith()
  expect(request.mock.calls.filter(([, init]) => init?.method === 'POST')).toHaveLength(1)
  expect(String(request.mock.calls[1][1]?.body)).not.toMatch(/private-|Test bun|6200|demo-key/)
})

it.each([
  ['Last month’s sales', 'sales.today'],
  ['Sales on 2026-01-21', 'sales.products.today'],
  ['Sales in 2025', 'sales.today'],
  ['Show sales for 12 January', 'sales.today'],
  ['Two orders of tea please', 'sales.today'],
  ['Clear today’s sales', 'sales.today'],
  ['Pay and close the sale', 'order'],
  ['Total sales today and add one tea', 'order'],
  ['Tell me sales today', 'menu'],
  ['Print receipt #0002', 'order'],
  ['Show receipt #0002', 'sales.today'],
  ['Assign barcode 00123456 to Cappuccino', 'order'],
  ['Add barcode 00123456', 'menu'],
  ['Resume Table 4', 'order'],
  ['Two teas, takeaway', 'hold'],
  ['Generate a recipe for buns', 'menu'],
  ['Plan 10 bread packets, made today, expires in 7 days', 'recipe'],
  ['Complete a batch and deduct stock', 'batch'],
  ['Print a batch label', 'batch'],
  ['Show today’s sales', 'batch'],
  ['Reconcile my invoices', 'unsupported'],
  ['Apply branding from https://example.org/logo.svg', 'branding'],
  ['Set invoice text to #444444 and print it', 'branding'],
  ['Use NuArk preset', 'menu'],
  ['Use NuArk preset and save', 'branding'],
  ['Last invoice', 'branding'],
])('rejects out-of-scope or conflicting routing for %s', async (prompt, intent) => {
  const { ask, readToday } = model(intent)
  await expect(ask(prompt)).rejects.toMatchObject({ statusCode: 422 })
  expect(readToday).not.toHaveBeenCalled()
})

it.each([{ changes: [] }, { task: 'order' }, { prompt: 'echo' }, { price: 1 }, { sql: 'SELECT' }])(
  'rejects model arguments before opening any workspace %#', async extra => {
    const { ask, readToday } = model('order', extra)
    await expect(ask('Add tea')).rejects.toMatchObject({ statusCode: 503 })
    expect(readToday).not.toHaveBeenCalled()
  },
)

it('keeps evaluation and connection checks read-only', async () => {
  const { readToday } = model('order')
  await expect(askSales('Add tea', readToday, config, key)).rejects.toMatchObject({ statusCode: 422 })
  expect(readToday).not.toHaveBeenCalled()
  model('order')
  await expect(checkSalesIntent(config.baseUrl, key)).rejects.toMatchObject({ kind: 'invalid' })
})
