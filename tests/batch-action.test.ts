import { expect, it, vi } from 'vitest'
import { askAssistant } from '../server/assistant'
import { batchAction } from '../shared/batchAction'

const config = { baseUrl: 'http://127.0.0.1:4000', model: 'default', catalog: 'info', requiresKey: true } as const

it.each([
  ['Dispatch 7 units from batch #0001', 'dispatch'],
  ['Send 7 units from batch 1 to the outlet.', 'dispatch'],
  ['Receive 7 units from batch 1', 'receive'],
  ['Request 7 units from bakery batch 1', 'request'],
  ['Report 7 units as waste from batch 1', 'waste'],
  ['Record 7 packets completed for batch 1', 'output'],
])('routes %s to a batch review without sending a model request or reading sales', async (prompt, action) => {
  const readToday = vi.fn()
  expect(batchAction(prompt)).toEqual({ number: 1, action, quantity: 7 })
  await expect(askAssistant(prompt, readToday, config)).resolves.toStrictEqual({ task: 'batch' })
  expect(readToday).not.toHaveBeenCalled()
})

it.each([
  'Dispatch 7 units from batch 1 and receive 7 units from batch 1',
  'Dispatch 7 units from batch 1 and charge ₹420',
  'Dispatch 0 units from batch 2',
  'Dispatch 1000 units from batch 1',
  'Dispatch 1.5 units from batch 1',
  'Receive 2 units from batch 0',
  'Dispatch 7 units from batch 2147483648',
])('leaves ambiguous or invalid quantities out of transfer forms for %s', text => {
  expect(batchAction(text)).toBeUndefined()
})
