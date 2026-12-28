import Fastify from 'fastify'
import { expect, test } from 'vitest'
import { buildApp } from '../server/app'
import { openStore } from '../server/store'
import { actionCatalogue, localOperation } from '../shared/actions/index'
import { insightKeys, insightRequest, insightTopics } from '../shared/insights'
import { groups } from './coverage/routes'
import { matches, type Coverage, type ExampleRef } from './coverage/contract'

const rows = groups.flatMap(group => Object.entries(group))
const catalogue = actionCatalogue(Date.UTC(2026, 3, 5))

// Observe registered routes, including dynamic segments and optional modules. Ignore only
// the framework's implicit HEAD mirror of each GET. Explicit HEAD handlers remain visible.
async function registeredRoutes() {
  const paths: string[] = []
  const app = Fastify({ exposeHeadRoutes: false })
  app.addHook('onRoute', ({ method, url }) => {
    for (const verb of [method].flat()) paths.push(verb + ' ' + url)
  })
  const store = await openStore(undefined, undefined, false, undefined, true)
  try {
    buildApp(store, undefined, undefined, undefined, false, app)
    await app.ready()
    return paths
  } finally {
    await app.close()
    await store.close()
  }
}

function compareRoutes(observed: string[], mapped: string[]) {
  return {
    missing: observed.filter(path => !mapped.includes(path)),
    stale: mapped.filter(path => !observed.includes(path)),
    duplicated: mapped.filter((key, i) => mapped.indexOf(key) !== i),
  }
}

function evidence(ref: ExampleRef) {
  return catalogue.filter(item => matches(ref, item))
}

function verifyExample(ref: ExampleRef) {
  const examples = evidence(ref)
  expect(examples, JSON.stringify(ref)).not.toHaveLength(0)
  for (const { source, text, task, id, policy, access } of examples) {
    if (source === 'local') expect(localOperation(text), text).toEqual({ task, id, policy, access })
  }
}

function checkCoverage(route: string, coverage: Coverage) {
  if (coverage.insights) {
    expect(route).toBe('POST /api/assistant/insight')
    expect(insightKeys.length).toBeGreaterThan(0)
    for (const topic of insightKeys) {
      expect(insightRequest(insightTopics[topic].prompt)).toEqual({ topic, detail: false })
    }
  } else if (coverage.topic) {
    const topic = coverage.topic
    expect(route).toBe('GET /api/company/' + topic)
    expect(insightTopics[topic].task).toBe('general')
    expect(insightRequest(insightTopics[topic].prompt)).toEqual({ topic, detail: false })
  } else if (!coverage.examples.length) expect(coverage.control?.trim().length).toBeGreaterThan(20)
  for (const ref of coverage.examples) verifyExample(ref)
}

test('P02-A every HTTP method and path has exactly one current workflow mapping', async () => {
  const observed = await registeredRoutes()
  expect(compareRoutes(observed, rows.map(([route]) => route))).toEqual({ missing: [], stale: [], duplicated: [] })
})

test.each(rows)('P02-A workflow evidence for %s', checkCoverage)

test('P02-A each action owner, identifier and policy has at least one workflow', () => {
  const refs = rows.flatMap(([, row]) => row.examples)
  const missing = catalogue.filter(item => !refs.some(ref =>
    ref.owner === item.owner && ref.id === item.id && ref.policy === item.policy))
  expect(missing.map(item => [item.owner, item.id, item.policy])).toEqual([])
})

test('P02-A rejects added or stale endpoints, duplicate claims, missing examples and wrong policies', () => {
  const known = 'GET /api/foo'
  const stale = 'PUT /api/foo'
  const added = 'POST /api/foo'
  expect(compareRoutes([known, added], [known, known, stale])).toEqual({
    missing: [added], duplicated: [known], stale: [stale],
  })
  expect(evidence({ owner: 'missing', id: 'books.account', policy: 'review' })).toHaveLength(0)
  expect(evidence({ owner: 'books', id: 'books.missing', policy: 'read' })).toHaveLength(0)
  expect(evidence({ owner: 'books', id: 'books.account', policy: 'read' })).toHaveLength(0)
  expect(evidence({ owner: 'books', id: 'books.account', policy: 'review', text: 'Not a real example' })).toHaveLength(0)
})
