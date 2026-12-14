import { expect, test } from 'vitest'
import { browsePrompt } from './browsePrompt'

test.each([
  ['Show menu items', { task: 'menu', action: 'menu', filter: 'All', query: '' }],
  ['Show available menu items', { task: 'menu', filter: 'Available' }],
  ['Show archived menu items', { task: 'menu', action: 'archived', filter: 'Archived' }],
  ['Find menu items for 00001234', { task: 'menu', query: '00001234' }],
  ['Show recipe for Pineapple Cake', { task: 'recipe', product: 'Pineapple Cake' }],
  ['Show ingredients for Sourdough Loaf', { task: 'recipe', product: 'Sourdough Loaf' }],
  ['List today’s receipts', { task: 'sales', action: 'receipts' }],
  ['Show average order value today', { task: 'sales', action: 'average' }],
] as const)('%s opens the corresponding read view', (text, result) => {
  expect(browsePrompt(text)).toMatchObject(result)
})

test.each([
  'Show receipts yesterday', 'Show receipts today and refund #1', 'Print receipt 1', 'Archive Tea',
  'Show recipe for', 'Generate ingredients for Cake', 'Show recipe for ' + 'A'.repeat(65),
])('rejects unsupported or non-browsing request %s', text => {
  expect(browsePrompt(text)).toBeUndefined()
})
