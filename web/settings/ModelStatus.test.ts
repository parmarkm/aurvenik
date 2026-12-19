import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test, vi } from 'vitest'
import type { ApiCheck, Settings } from '../../shared/settings'
import { ModelScope, ModelStatus } from './ModelStatus'
import { discoveredModel, type Setup } from './useApiSetup'

const saved: Settings['ai'] = {
  enabled: true, baseUrl: 'http://127.0.0.1:4000', catalog: 'models', model: 'default', requiresKey: true,
}
const open: ApiCheck = { state: 'ready', catalog: 'models', models: ['other', 'default'], requiresKey: false }

function render(state: Setup['state'], value = saved) {
  const run = vi.fn()
  const html = renderToStaticMarkup(createElement(ModelStatus, { value, state, test: run }))
  expect(run).not.toHaveBeenCalled()
  return html
}

test('configured and discovered models stay distinct from tested inference', () => {
  const configured = render({})
  expect(configured).toContain('Configured model')
  expect(configured).toContain('POST /v1/chat/completions')
  expect(configured).not.toContain('Model passed')
  const found = render({ connected: true, limit: 32768 })
  expect(found).toContain('Server default')
  expect(found).toContain('32,768 input tokens')
  expect(found).toContain('API key required')
  expect(found).not.toContain('verified')
  const checked = render({ connected: true, passed: true })
  expect(checked).toContain('Model passed')
  expect(checked).toContain('API key verified')
  expect(checked).toContain('No sales records were read')
})

test('native and existing direct routes display the actual chat path with no false success', () => {
  for (const catalog of ['tags', undefined] as const) {
    const html = render({ connected: true, error: 'missing' }, { ...saved, catalog, requiresKey: false })
    expect(html).toContain('POST /api/chat')
    expect(html).toContain('Model test failed')
    expect(html).not.toContain('API key verified')
    expect(html).not.toContain('Model passed')
  }
})

test('public discovery retains a saved chat key requirement only for the same route', () => {
  expect(discoveredModel(saved, saved.baseUrl, open)).toEqual(saved)
  expect(discoveredModel(saved, 'http://127.0.0.1:4001', open).requiresKey).toBe(false)
  expect(discoveredModel(saved, saved.baseUrl, { ...open, catalog: 'tags' }).requiresKey).toBe(false)
  expect(discoveredModel(saved, saved.baseUrl, { ...open, models: ['other'] }).model).toBe('')
  expect(discoveredModel(saved, saved.baseUrl, { state: 'key-required', rejected: true }).model).toBe('')
})

test('settings explain the language model and operations that stay local', () => {
  const html = renderToStaticMarkup(createElement(ModelScope))
  expect(html).toContain('Language model (LLM)')
  expect(html).toContain('suggests ingredients')
  expect(html).toContain('On this counter')
  expect(html).toContain('calculates stock')
})
