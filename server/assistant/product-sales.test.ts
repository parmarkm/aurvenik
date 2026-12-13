import { afterEach, expect, test, vi } from 'vitest'
import type { Sale, SaleLine, SalesSummary } from '../../shared/contracts'
import { productSales, rankProducts } from '../../shared/productSales'
import { askSales } from './index'

function receipt(number: number, lines: SaleLine[]): Sale {
  return {
    number, operationId: 'private-' + number, createdAt: '2026-12-13T08:30:00Z',
    service: 'Dine in', lines, total: lines.reduce((sum, l) => sum + l.price * l.quantity, 0),
  }
}

const bread = { productId: 'bread', name: 'Sourdough', price: 6010, quantity: 2 }
const coffee = { productId: 'coffee', name: 'Cappuccino', price: 12050, quantity: 1 }
const summary: SalesSummary = {
  day: '2026-12-13', count: 2, total: 37970, sales: [
    receipt(12, [coffee, bread]),
    receipt(13, [{ ...coffee, name: 'Large Cappuccino', price: 13900 }]),
  ],
}
const expected = {
  day: summary.day, count: 2, total: 37970,
  products: [
    { productId: 'coffee', name: 'Large Cappuccino', quantity: 2, orders: 2, total: 25950 },
    { productId: 'bread', name: 'Sourdough', quantity: 2, orders: 1, total: 12020 },
  ],
}

test('rankings use sold prices and latest sold name, without editing or exposing individual receipts', () => {
  const initial = structuredClone(summary)
  expect(productSales(summary)).toStrictEqual(expected)
  expect(productSales({ ...summary, sales: [...summary.sales].reverse() })).toStrictEqual(expected)
  expect(productSales(summary)).toStrictEqual(expected)
  expect(summary).toStrictEqual(initial)
})

test('receipts containing multiple lines per product count once and identical names stay separate by ID', () => {
  const sale = receipt(1, [bread, bread, { ...bread, productId: 'other' }])
  const report = productSales({ day: summary.day, count: 1, total: sale.total, sales: [sale] })
  expect(report.products).toEqual([
    { productId: 'bread', name: 'Sourdough', quantity: 4, orders: 1, total: 24040 },
    { productId: 'other', name: 'Sourdough', quantity: 2, orders: 1, total: 12020 },
  ])
  expect(report.products.reduce((amount, row) => amount + row.total, 0)).toBe(report.total)
})

test('ranking by quantity, order count or sales is deterministic when totals tie', () => {
  const [latte, loaf] = expected.products
  const tied = { ...loaf, total: latte.total, quantity: 4 }
  const rows = [tied, latte]
  expect(rankProducts(rows, 'orders')).toEqual([latte, tied])
  expect(rankProducts(rows, 'total')).toEqual([latte, tied])
  expect(rankProducts(rows, 'quantity')).toEqual([tied, latte])
  expect(rows).toEqual([tied, latte])
})

test('empty days have no products or fabricated sales', () => {
  const figures = { day: '2026-12-13', count: 0, total: 0 }
  expect(productSales({ ...figures, sales: [] })).toEqual({ ...figures, products: [] })
})

const config = { model: 'default', catalog: 'info' as const, baseUrl: 'http://127.0.0.1:4000' }
const prompt = 'Give me product by sales for today'

function model(content: string) {
  const fetch = vi.fn<typeof globalThis.fetch>()
    .mockResolvedValueOnce(Response.json({ data: [{ model_name: 'default' }] }))
    .mockResolvedValueOnce(Response.json({ choices: [{ message: { content } }] }))
  vi.stubGlobal('fetch', fetch)
  return fetch
}

afterEach(() => vi.unstubAllGlobals())

test('AI reads the same product report and sends no receipt data to the default model', async () => {
  const request = model('{"operation":"sales.products.today"}')
  const readToday = vi.fn(async () => summary)
  await expect(askSales(prompt, readToday, config)).resolves.toEqual(productSales(summary))
  expect(readToday).toHaveBeenCalledExactlyOnceWith()
  const body = String(request.mock.calls[1][1]?.body)
  expect(body).not.toMatch(/private-|Cappuccino|37970/)
  expect(JSON.parse(body)).toMatchObject({
    model: 'default', messages: [{ role: 'system' }, { role: 'user', content: prompt }],
  })
})

test.each([
  ['Item sales last month', '{"operation":"sales.products.today"}', 422],
  ['Give me product sales for yesterday', '{"operation":"sales.products.today"}', 422],
  ['Sales on 2026-12-12', '{"operation":"sales.today"}', 422],
  ['By payment method', '{"operation":"unsupported"}', 422],
  [prompt, '{"operation":"sales.products.today","total":1}', 503],
  [prompt, '{"operation":"sales.products.today","products":[]}', 503],
  [prompt, '{"operation":"sales.products.today","query":"SQL"}', 503],
] as const)('rejects unsupported requests and model-supplied numbers before reading %#', async (text, output, code) => {
  model(output)
  const readToday = vi.fn()
  await expect(askSales(text, readToday, config)).rejects.toMatchObject({ statusCode: code })
  expect(readToday).not.toHaveBeenCalled()
})
