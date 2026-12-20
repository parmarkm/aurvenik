import { expect, onTestFinished, test, vi } from 'vitest'
import { checkRoute } from '../../server/assistant/promptAccess'
import { actionCatalogue } from '../../shared/actions/index'
import { assistantLibrary } from '../../shared/promptExamples'
import { staffRoles, type StaffRole, type StaffScope } from '../../shared/staff'
import { localOnly } from '../../shared/operations'
import { trialPrompt, type TrialIntent } from '../../shared/trialPrompt'
import { buildSignedInApp } from '../../tests/fixture-app'
import { counterFixture } from '../../tests/menu-fixture'

const prompts = actionCatalogue(0).filter(row => row.owner === 'trials')
const inventory: StaffScope = { blocked: false, materialReceipt: true, productReceipt: true, dispatch: true, review: ['bakery'] }
const restricted = new Set(['commitReference', 'evaluatePanel', 'comparePortions', 'prepareSop', 'signReview'])

function authorized(role: StaffRole, { action, clearance, materials }: TrialIntent, scope: StaffScope | null) {
  if (scope?.blocked) return false
  if (role === 'admin') return true
  if (scope && !scope.recipeTrial) return false
  if (materials) return (!scope || scope.materialReceipt) && (role === 'chef' || role === 'executive-chef')
  if (action === 'promoteTrial' || action === 'withdrawSop' || action === 'linkTrialIssue') return false
  return role === 'executive-chef' || (role === 'chef' && !restricted.has(action) && !clearance)
}

function checkAccess(role: StaffRole, scope: StaffScope | null) {
  const help = new Set(assistantLibrary(role, 0, false, scope).flatMap(group => group.rows.map(row => row.text)))
  for (const { text, id } of prompts) {
    const intent = trialPrompt(text)
    if (!intent) throw new Error('Unresolved prompt ' + text)
    expect('trials.' + intent.action, text).toBe(id)
    const allowed = authorized(role, intent, scope)
    expect(help.has(text), text).toBe(allowed)
    if (allowed) expect(checkRoute('', text, role, scope)).toEqual({ destination: 'recipe' })
    else expect(() => checkRoute('', text, role, scope)).toThrow(/account/)
  }
}

test.each(staffRoles)('P05-A scoped help and prompt access agree for %s', role => {
  checkAccess(role, null)
  checkAccess(role, inventory)
  checkAccess(role, { ...inventory, recipeTrial: false })
  checkAccess(role, { ...inventory, recipeTrial: true })
  checkAccess(role, { ...inventory, recipeTrial: true, materialReceipt: false })
  checkAccess(role, { ...inventory, recipeTrial: true, blocked: true })
})

test('P05-A all actions including defect reports and prior issue matches remain private on other assistant paths', () => {
  expect(new Set(prompts.map(row => row.id)).size).toBe(21)
  for (const { text } of prompts) {
    expect(localOnly(text), text).toBe(true)
    for (const path of ['/recipe', '/order', '/hold', '/menu', '/batch']) {
      expect(checkRoute(path, text, 'admin'), text).toEqual({ invalid: true })
    }
  }
})

test.each([true, false])('P05-A the dispatcher only opens Recipes, model configured %s', async enabled => {
  const studio = { read: vi.fn(), save: vi.fn(), file: vi.fn(), preview: vi.fn(), cancel: vi.fn(), reference: vi.fn() }
  const store = { ...counterFixture(), studio, today: vi.fn(), checkout: vi.fn(), settings: { read: async () => ({}), write: vi.fn() } }
  const app = buildSignedInApp(store, enabled ? { baseUrl: 'http://127.0.0.1:1', model: 'default' } : undefined)
  const fetch = vi.fn()
  vi.stubGlobal('fetch', fetch)
  onTestFinished(async () => { vi.unstubAllGlobals(); await app.close() })
  const ask = (prompt: string) => app.inject({ method: 'POST', url: '/api/assistant', payload: { prompt } })
  for (const { text } of prompts) expect((await ask(text)).json(), text).toEqual({ task: 'recipe' })
  expect((await ask('Show the private SOP and approve V001')).statusCode).toBe(422)
  for (const { text: prompt } of prompts) {
    const result = await app.inject({ method: 'POST', url: '/api/assistant/recipe', payload: { prompt } })
    expect(result.statusCode, prompt).toBe(422)
  }
  for (const operation of [...Object.values(studio), fetch, store.recipes.save, store.today, store.checkout]) {
    expect(operation).not.toHaveBeenCalled()
  }
})
