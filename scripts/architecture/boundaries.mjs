import { isBuiltin } from 'node:module'
import { cycles, portablePaths } from './inventory.mjs'

// Keep the transaction context separate from subscriptions that consume row
// projections. Each flat adapter owns its operations, independent of workflows
// that combine them. A workspace owns its UI and its local private helpers.
export function owner(path) {
  const [layer, feature, file] = path.replace(/\.[cm]?tsx?$/, '').split('/')
  if (layer === 'server' && feature === 'store') {
    if (path === 'server/store/activity/context.ts') return 'store/transaction'
    return 'store/' + file
  }
  if (path === 'web/ReceiptBrand.tsx') return 'web/branding'
  if (path === 'web/materials/api.ts') return 'web/materials-api'
  return layer + '/' + feature
}

const drivers = /^(?:@electric-sql\/pglite|drizzle-orm|pg|better-sqlite3|node:sqlite)(\/|$)/
const allowed = {
  web: ['web', 'shared', 'modules'],
  shared: ['shared', 'modules'],
  modules: ['modules', 'shared'],
  server: ['server', 'shared', 'modules'],
}

function forbidden(from, edge, internal) {
  const { target, type } = edge
  const [layer] = from.split('/')
  const storage = from.startsWith('server/store/')
  if (from.startsWith('server/ports/') && !type) return 'runtime dependency in a service contract'
  if (!internal) {
    if (drivers.test(target) && !storage) return 'database adapter outside storage'
    if (layer !== 'server' && (isBuiltin(target) || /^(node:|fastify$)/.test(target))) return 'server dependency'
    if (layer !== 'web' && /^react(?:-dom)?(\/|$)/.test(target)) return 'view dependency'
    if (/^(\/|@\/|#|tests\/)/.test(target)) return 'unresolved internal import'
    return
  }
  if (!allowed[layer].includes(target.split('/')[0])) return 'wrong layer'
  if (layer === 'modules' && target.startsWith('shared/') && !type) return 'domain rule importing application code'
  if (target.startsWith('server/store/') && !storage && (from !== 'server/main.ts' ||
    !['server/store/index.ts', 'server/store/practiceStock.ts'].includes(target))) return 'use an injected service'
  if (storage && target.startsWith('server/') && !target.startsWith('server/store/') &&
    !/^server\/(ports\/|operator\.ts|profileFile\.ts|staff-config\.ts)/.test(target)) return 'adapter depends on delivery'
}

export function dependencies(graph) {
  const owners = new Map()
  for (const [from, file] of graph) {
    const source = owner(from)
    if (!owners.has(source)) owners.set(source, new Map())
    const edges = owners.get(source)
    for (const { target, type } of file.imports) {
      if (!graph.has(target)) continue
      const destination = owner(target)
      if (destination === source || (type && edges.has(destination))) continue
      edges.set(destination, { target: destination, type })
    }
  }
  return new Map([...owners].map(([name, edges]) => [name, { imports: [...edges.values()] }]))
}

export function verify(graph, surfaces, approved) {
  const errors = cycles(graph).map(path => 'runtime cycle ' + path.join(' → '))
  errors.push(...portablePaths(graph))
  const owners = dependencies(graph)
  for (const cycle of cycles(owners)) errors.push('owner cycle ' + cycle.join(' → '))
  if (approved) {
    for (const [name, { imports }] of owners) {
      const allow = approved[name]
      if (!allow) errors.push('unregistered owner ' + name)
      else for (const { target, type } of imports) {
        if (allow.includes(target) || (type && allow.includes('type ' + target))) continue
        errors.push('unapproved dependency ' + name + ' → ' + target)
      }
    }
  }
  for (const [from, file] of graph) {
    for (const edge of file.imports) {
      const { target, line, names } = edge
      const internal = graph.has(target)
      const violation = forbidden(from, edge, internal)
      if (violation) errors.push(from + ':' + line + ' → ' + target + ' · ' + violation)
      if (!internal || owner(from) === owner(target)) continue
      if (target.startsWith('web/api/') && target !== 'web/api/advice.ts') {
        errors.push(from + ':' + line + ' → import the browser API facade')
      }
      for (const name of names) {
        if (name === '*' && (edge.kind !== 'dynamic' || from !== 'web/App.tsx')) {
          errors.push(from + ':' + line + ' → use named imports from ' + target)
        }
        const surface = surfaces[target] ?? []
        if (!surface.includes(name)) errors.push(from + ':' + line + ' → private ' + target + '#' + name)
      }
    }
  }
  return errors
}
