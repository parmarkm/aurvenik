import { test } from 'node:test'
import { deepEqual, match, throws } from 'node:assert/strict'
import { inventory } from './inventory.mjs'
import { verify } from './boundaries.mjs'

const client = 'web/books/Balance.tsx'
const facade = 'web/materials/api.ts'
const surface = { [facade]: ['summary'] }

function check(code, implementation = 'export const summary = () => 42', api = surface) {
  const graph = inventory(new Map([[client, code], [facade, implementation]]))
  return verify(graph, api)
}

test('a compatible private rewrite needs no change to the public list or importing file', () => {
  const consumer = "import { summary as total } from '../materials/api'"
  deepEqual(check(consumer), [])
  deepEqual(check(consumer, 'const privateTotal = 42; export function summary() { return privateTotal }'), [])
})

test('private names fail through aliases, re-exports, type imports and dynamic loading', () => {
  for (const code of [
    "import { draft as summary } from '../materials/api'",
    "export { draft as summary } from '../materials/api'",
    "import type { draft } from '../materials/api'",
    "export type Contract = import('../materials/api').draft",
    "const draft = await import('../materials/api')",
    "const draft = require('../materials/api')",
  ]) match(check(code).join(), /private/)
  throws(() => check('const draft = await import(path)'), /literal module path/)
})

test('an approved name cannot authorize a runtime dependency cycle or an import from storage', () => {
  const cycle = check("import { summary } from '../materials/api'", "import { Balance } from '../books/Balance'")
  match(cycle[0], /runtime cycle/)
  const target = 'server/store/index.ts'
  const graph = inventory(new Map([
    ['server/books.ts', "import type { openStore } from './store'"],
    [target, 'export function openStore() {}'],
    ['shared/books/index.ts', "export * from '../../server/store'"],
  ]))
  const errors = verify(graph, { [target]: ['openStore', '*'] })
  match(errors.join(), /injected service/)
  match(errors.join(), /wrong layer/)
})

test('new units, nested callbacks, methods and named exports are inventoried deterministically', () => {
  const files = new Map([[client, 'export class Form { read(){ return [1].map(n => n + 1) } }']])
  const graph = inventory(files)
  deepEqual(graph, inventory(files))
  deepEqual(graph.get(client).exports, ['Form'])
  deepEqual(graph.get(client).functions.map(row => row.name), ['read', '[1].map callback'])
})

test('a published symbol still needs an approved consuming owner and an approved runtime edge', () => {
  const graph = inventory(new Map([
    [client, "import { summary } from '../materials/api'"],
    [facade, 'export const summary = () => 42'],
  ]))
  const allowed = { 'web/books': ['type web/materials-api'], 'web/materials-api': [] }
  match(verify(graph, surface, allowed).join(), /unapproved dependency/)
  deepEqual(verify(graph, surface, { ...allowed, 'web/books': ['web/materials-api'] }), [])
  match(verify(graph, surface, {}).join(), /unregistered owner/)
})

test('two workflows cannot form a runtime cycle even through separate entry points', () => {
  const graph = inventory(new Map([
    ['web/books/Review.tsx', "import { view } from '../materials/View'"],
    ['web/materials/View.tsx', 'export const view = () => null'],
    ['web/materials/Bill.tsx', "import { link } from '../books/Link'"],
    ['web/books/Link.tsx', 'export const link = () => null'],
  ]))
  const api = { 'web/materials/View.tsx': ['view'], 'web/books/Link.tsx': ['link'] }
  match(verify(graph, api).join(), /owner cycle/)
})

test('a new domain consumer cannot cross into views, platform drivers or untyped aliases', () => {
  const graph = inventory(new Map([
    ['modules/orders/index.ts', "import 'react'; import 'node:fs'; import 'pg'; import 'fastify'"],
    ['server/ports/index.ts', "import { service } from '../service'"],
    ['server/service.ts', 'export const service = 1'],
  ]))
  const errors = verify(graph, { 'server/service.ts': ['service'] }).join()
  for (const pattern of [/server dependency/, /view dependency/, /database adapter/, /service contract/]) match(errors, pattern)
  throws(() => check("import '@aurvenik/unlisted'"), /workspace module/)
})

test('ports do not load external runtime modules, even platform builtins', () => {
  const graph = inventory(new Map([
    ['server/ports/stock.ts', "import 'node:fs'"],
    ['modules/stock/index.ts', "import 'fs'"],
  ]))
  const violations = verify(graph, {}).join()
  match(violations, /runtime dependency in a service contract/)
  match(violations, /server dependency/)
})

test('extensionless imports must select the same file on case-insensitive volumes', () => {
  const files = new Map([
    ['web/trials/worksheets.ts', 'export const latestSheets = () => []'],
    ['web/trials/Worksheets.tsx', 'export const Sheet = () => null'],
    ['web/trials/Record.tsx', "import { Sheet } from './Worksheets'"],
  ])
  match(verify(inventory(files), {}).join(), /Record.tsx:1.*Worksheets\.tsx.*worksheets\.ts/)
  files.set('web/trials/WorksheetViews.tsx', 'export const Sheet = () => null')
  files.set('web/trials/Worksheets.tsx', "export { Sheet } from './WorksheetViews'")
  files.set('web/trials/Record.tsx', "import { Sheet } from './WorksheetViews'; import { latestSheets } from './worksheets'")
  deepEqual(verify(inventory(files), {}), [])
})

test('files with identical case-folded paths cannot share one checkout', () => {
  const graph = inventory(new Map([['web/trials/Run.ts', ''], ['web/trials/run.ts', '']]))
  match(verify(graph, {}).join(), /Run\.ts.*run\.ts/)
})
