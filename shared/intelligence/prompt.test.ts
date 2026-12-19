import { expect, test } from 'vitest'
import { checkRoute } from '../../server/assistant/promptAccess'
import { localOnly, localOperation } from '../operations'
import { promptLibrary } from '../promptExamples'

test.each(['Show background intelligence', 'Shift priorities', 'Check production and material alerts'])(
  '%s reaches the production-only dashboard brief without inference', text => {
    expect(localOperation(text)).toEqual({ task: 'dashboard', policy: 'read', id: 'intelligence', access: 'production' })
    expect(checkRoute('', text, 'chef')).toEqual({ destination: 'dashboard' })
    expect(() => checkRoute('', text, 'cashier')).toThrow(/account/)
    expect(checkRoute('/batch', text, 'chef')).toEqual({ invalid: true })
  })

test('mixed requests stay local and prompt examples are permission filtered', () => {
  const text = 'Show background intelligence'
  expect(localOnly(text + ' and order milk')).toBe(true)
  expect(checkRoute('', text + ' and order milk', 'admin')).toEqual({ invalid: true })
  for (const role of ['cashier', 'chef'] as const) {
    expect(promptLibrary(role, Date.now()).flatMap(g => g.rows).some(r => r.text === text)).toBe(role === 'chef')
  }
})
