import { afterEach, expect, test, vi } from 'vitest'
import { askAssistant } from '../../server/assistant'
import { checkedAnswer, checkRoute, salesReader } from '../../server/assistant/promptAccess'
import { actionCatalogue } from '../../shared/actions/index'
import { insightRequest } from '../../shared/insights'
import { staffRoles } from '../../shared/staff'
import { allows } from './index'

const examples = actionCatalogue(0).filter(row => row.source === 'model')
const config = { baseUrl: 'http://localhost:4000', model: 'default' }
const day = '2026-12-14'
const sale = {
  number: 1, total: 1000, operationId: 'one', createdAt: day, service: 'Takeaway' as const,
  lines: [{ name: 'Tea', productId: 'tea', price: 1000, quantity: 1 }],
}
const report = { day, total: 1000, count: 1, sales: [sale] }

afterEach(() => { vi.unstubAllGlobals() })

test.each(examples)('model example $text reaches its declared editor or sales result', async row => {
  const { id, text, task, access } = row
  expect(insightRequest(text)).toBeUndefined()
  expect(checkRoute('', text, 'admin')).toEqual({})
  const read = vi.fn(async () => report)
  const message = { content: JSON.stringify({ operation: id }) }
  const request = vi.fn(async () => Response.json({ done: true, message }))
  vi.stubGlobal('fetch', request)
  const answer = await askAssistant(text, read, config)
  expect(request).toHaveBeenCalledTimes(1)
  expect(read).toHaveBeenCalledTimes(task === 'sales' ? 1 : 0)
  if (task === 'sales') expect(answer).toMatchObject({ day, count: 1, total: 1000 })
  else expect(answer).toEqual({ task })
  if (id === 'sales.receipt.today') expect(answer).toMatchObject({ receipt: sale })
  if (id === 'sales.products.today') expect(answer).toHaveProperty('products')
  for (const role of [undefined, ...staffRoles]) {
    const check = task === 'sales' ? salesReader(role, read) : () => checkedAnswer(answer, text, role)
    if (allows(role, access)) expect(check).not.toThrow()
    else expect(check).toThrow(/access|counter staff/)
  }
})
