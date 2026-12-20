import { readFileSync } from 'node:fs'
import { currentSources, floor, previousSources } from '../compatibility/source.mjs'
import { inventory, cycles } from './inventory.mjs'
import { dependencies, owner, verify } from './boundaries.mjs'

function summary(graph) {
  const owners = {}
  for (const [path, entry] of graph) {
    const key = owner(path)
    const row = owners[key] ??= { files: 0, functions: 0, exports: 0, dependencies: new Set() }
    row.files++
    row.functions += entry.functions.length
    row.exports += entry.exports.length
    for (const { target } of entry.imports) {
      if (graph.has(target) && owner(target) !== key) row.dependencies.add(owner(target))
    }
  }
  return Object.fromEntries(Object.entries(owners).map(([key, row]) =>
    [key, { ...row, dependencies: [...row.dependencies].sort() }]))
}

function audit(graph) {
  const rows = [...graph.values()]
  const sum = key => rows.reduce((count, row) => count + row[key].length, 0)
  return { files: graph.size, owners: Object.keys(summary(graph)).length, functions: sum('functions'),
    exportDeclarations: sum('exports'), imports: sum('imports'), cycles: cycles(graph), ownerCycles: cycles(dependencies(graph)).length }
}

const graph = inventory(currentSources())
const api = JSON.parse(readFileSync(new URL('./public.json', import.meta.url), 'utf8'))
const allowed = JSON.parse(readFileSync(new URL('./dependencies.json', import.meta.url), 'utf8'))
const violations = verify(graph, api, allowed)
if (process.argv.includes('--json')) {
  const files = Object.fromEntries([...graph].map(([path, entry]) => [path, { owner: owner(path), ...entry }]))
  console.log(JSON.stringify({ totals: audit(graph), owners: summary(graph), files, violations }, null, 2))
} else {
  if (process.argv.includes('--compare')) console.log('P02', audit(inventory(previousSources(floor))))
  console.log('Current', audit(graph))
}
if (violations.length) {
  console.error(violations.join('\n'))
  process.exitCode = 1
}
