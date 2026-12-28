import { expect, test } from 'vitest'
import { actionCatalogue, actionPacks, type ActionPack, type PromptExample } from '../../shared/actions/index'
import { insightKeys, insightRequest, insightTopics } from '../../shared/insights'
import { localOnly, localOperation, permits } from '../../shared/operations'
import { assistantLibrary } from '../../shared/promptExamples'
import { staffRoles } from '../../shared/staff'
import { checkRoute } from '../../server/assistant/promptAccess'
import { destination } from '../../web/PromptRoute'
import { staffPage } from '../../web/Header'
import { allowsTask } from './index'

const now = Date.parse('2026-12-14T00:00:00Z')
const catalogue = actionCatalogue(now)
const local = catalogue.filter(row => row.source === 'local')

function verifyOwner(pack: ActionPack, samples: PromptExample[]) {
  const rows = samples.filter(row => row.owner === pack.owner)
  const handlers = new Set([...pack.routes, ...(pack.priority ?? []).map(handler => handler.resolve)])
  if (!handlers.size || !rows.length) throw new Error('No local examples for ' + pack.owner)
  for (const handle of handlers) {
    if (!rows.some(row => handle(row.text)?.id === row.id)) throw new Error('Unexercised parser for ' + pack.owner)
  }
  for (const { id, task, policy, access, text } of rows) {
    const expected = { id, task, policy, access }
    expect([...handlers].some(handle => handle(text)?.id === id), text).toBe(true)
    expect(localOperation(text), text).toEqual(expected)
    expect(insightRequest(text), text).toBeUndefined()
  }
}

test('all installed owners have examples for each parser and distinct prompts', () => {
  expect(new Set(catalogue.map(row => row.text)).size).toBe(catalogue.length)
  expect(new Set(actionPacks.map(pack => pack.owner)).size).toBe(actionPacks.length)
  for (const pack of actionPacks) verifyOwner(pack, local)
})

test('a pack exported in the actions folder cannot be silently omitted from registration', () => {
  const files = import.meta.glob(['../../shared/actions/*.ts', '!../../shared/actions/*.test.ts'], { eager: true })
  const exports = Object.values(files).flatMap(file => Object.values(file as object))
  const packs = exports.filter(value => value && typeof value === 'object' && 'routes' in value)
  expect(new Set(packs)).toEqual(new Set(actionPacks))
})

test('a missing parser example, changed permission or reassigned screen breaks the catalogue check', () => {
  const pack = actionPacks.find(item => item.owner === 'counter')!
  const missing = local.filter(row => !row.id.startsWith('cart.'))
  const permission = local.map(row => row.id === 'cart.release' ? { ...row, access: 'counter' as const } : row)
  const destination = local.map(row => row.id === 'counter.current' ? { ...row, task: 'batch' as const } : row)
  for (const altered of [missing, permission, destination]) expect(() => verifyOwner(pack, altered)).toThrow()
})

test.each([undefined, ...staffRoles])('help, screen and server enforce each local operation for %s', role => {
  const visible = new Set(assistantLibrary(role, now).flatMap(group => group.rows.map(row => row.text)))
  const offline = new Set(assistantLibrary(role, now, false).flatMap(group => group.rows.map(row => row.text)))
  for (const row of catalogue) {
    const { text, task, source } = row
    const allowed = permits(role, row)
    expect(visible.has(text), text).toBe(allowed)
    expect(offline.has(text), text).toBe(allowed && source === 'local')
    if (allowed) expect(staffPage(role, destination[task]), text).toBe(true)
    if (source !== 'local') continue
    if (allowed) expect(checkRoute('', text, role), text).toEqual({ destination: task })
    else expect(() => checkRoute('', text, role), text).toThrow(/account/)
  }
  for (const key of insightKeys) {
    const { task, prompt } = insightTopics[key]
    expect(insightRequest(prompt)).toMatchObject({ topic: key, detail: false })
    expect(visible.has(prompt)).toBe(allowsTask(role, task))
    expect(offline.has(prompt)).toBe(allowsTask(role, task))
  }
})

test.each([
  'Set recipe yield for Sourdough Loaf to 0 units', 'Set recipe yield for Sourdough Loaf to',
  'Start batch without a date', 'Update batch', 'Report outlet waste without a batch',
  'Record units for batch', 'Remove festival', 'Change season winter', 'Receive 2 of item',
])('incomplete command stays off provider and unrelated proposal routes: %s', text => {
  expect(localOperation(text)).toBeUndefined()
  expect(localOnly(text)).toBe(true)
  for (const path of ['', '/order', '/menu', '/hold', '/recipe', '/batch']) {
    expect(checkRoute(path, text, 'admin')).toEqual({ invalid: true })
  }
})

test.each(['More details', 'Show details for', 'Show details of', 'Prioritize these with AI', 'Refresh'])(
  'orphan report prompts stay local across assistant handlers: %s', text => {
    expect(insightRequest(text)).toBeUndefined()
    for (const path of ['', '/order', '/menu', '/hold', '/recipe', '/batch']) {
      expect(checkRoute(path, text, 'admin')).toEqual({ invalid: true })
    }
  },
)
