import { expect, test, vi } from 'vitest'
import { askAssistant } from '../server/assistant'
import { checkRoute } from '../server/assistant/promptAccess'
import { mappingPrompt } from './mappingPrompt'
import { localOnly, localOperation } from './operations'
import { promptLibrary } from './promptExamples'
import { staffRoles } from './staff'

const preview = 'Preview existing record mapping'
const show = 'Show existing record mapping'

test.each([preview, show])('routes %s to a repeatable local Owner read', text => {
  expect(mappingPrompt(text)).toEqual({ action: 'previewMapping' })
  const operation = { task: 'general', access: 'admin', policy: 'read', id: 'company.previewMapping' }
  expect(localOperation(text)).toEqual(operation)
  expect(checkRoute('', text, 'admin')).toEqual({ destination: 'general' })
  expect(checkRoute('/order', text, 'admin')).toEqual({ invalid: true })
  for (const role of staffRoles) {
    const rows = promptLibrary(role, 0).flatMap(group => group.rows)
    expect(rows.some(row => row.text === text && row.policy === 'read')).toBe(role === 'admin')
    if (role !== 'admin') expect(() => checkRoute('', text, role)).toThrow(/account/)
  }
})

test.each([
  preview + ' and save', show + ' for BAK', preview + '\n' + show,
  'Approve mapping', 'Map existing records to CAF', 'Migrate historical records', 'Reassign records',
])('keeps ambiguous and unsupported changes local without a destination (%s)', text => {
  expect(localOnly(text)).toBe(true)
  expect(mappingPrompt(text)).toBeUndefined()
  expect(checkRoute('', text, 'admin')).toEqual({ invalid: true })
})

test('the assistant never sends a historical mapping request to a model', async () => {
  const fetch = vi.fn()
  const read = vi.fn()
  const config = { baseUrl: 'http://localhost:4000', requiresKey: false, model: 'default' }
  vi.stubGlobal('fetch', fetch)
  try {
    await expect(askAssistant(preview, read, config)).resolves.toEqual({ task: 'general' })
    await expect(askAssistant('Apply the mapping', read, config)).rejects.toMatchObject({ statusCode: 422 })
    expect(fetch).not.toHaveBeenCalled()
    expect(read).not.toHaveBeenCalled()
  } finally { vi.unstubAllGlobals() }
})
