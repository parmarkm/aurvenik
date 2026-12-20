import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import ts from 'typescript'
import { expect, test } from 'vitest'

type File = { path: string; source: string }
type Owner = { path: string; table: string; symbol: string }

function sources(directory: string): File[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((item): File[] => {
    const path = directory + '/' + item.name
    if (item.isDirectory()) return sources(path)
    if (!/\.tsx?$/.test(path) || /\.test\.tsx?$/.test(path)) return []
    return [{ path, source: readFileSync(join(process.cwd(), path), 'utf8') }]
  })
}

function tableFactories(source: ts.SourceFile) {
  const factories = new Set(['pgTable'])
  for (const statement of source.statements) {
    if (!ts.isImportDeclaration(statement)) continue
    const names = statement.importClause?.namedBindings
    if (names && ts.isNamedImports(names)) {
      for (const entry of names.elements) {
        if (entry.propertyName?.text === 'pgTable') factories.add(entry.name.text)
      }
    }
  }
  return factories
}

function tables(file: File) {
  const tree = ts.createSourceFile(file.path, file.source, ts.ScriptTarget.Latest, true)
  const factories = tableFactories(tree)
  const owners: Owner[] = []
  const exported = new Set<string>()
  for (const statement of tree.statements) {
    if (ts.isExportDeclaration(statement) && statement.exportClause && ts.isNamedExports(statement.exportClause)) {
      for (const entry of statement.exportClause.elements) exported.add((entry.propertyName ?? entry.name).text)
    }
    if (ts.isExportAssignment(statement)) exported.add(statement.expression.getText())
    if (!ts.isVariableStatement(statement)) continue
    for (const declaration of statement.declarationList.declarations) {
      const call = declaration.initializer
      if (!call || !ts.isCallExpression(call)) continue
      const factory = call.expression.getText().split('.').at(-1)!
      if (!factories.has(factory)) continue
      const symbol = declaration.name.getText()
      if (statement.modifiers?.some(item => item.kind === ts.SyntaxKind.ExportKeyword)) exported.add(symbol)
      owners.push({ symbol, path: file.path, table: call.arguments[0].getText().slice(1, -1) })
    }
  }
  return { owners, exported }
}

function registrations(files: File[], errors: string[]) {
  const registered = new Map<string, string>()
  for (const file of files) {
    const { owners, exported } = tables(file)
    for (const { symbol, table, path } of owners) {
      if (exported.has(symbol)) errors.push(path + ' exposes table ' + symbol)
      if (registered.has(table)) errors.push(path + ' duplicates table ' + table)
      registered.set(table, path)
    }
  }
  return registered
}

// Match physical SQL targets in both Drizzle templates and PostgreSQL trigger text.
// FK definitions and audit trigger registrations refer to schema names by design.
function checkSql(file: File, owners: Map<string, string>, errors: string[]) {
  const targets = /\b(?:from|join|into|update|truncate(?:\s+table)?|lock\s+table|alter\s+table|drop\s+table)\s+(?:public\.)?"?(\w+)/gi
  for (const [, target] of file.source.matchAll(targets)) {
    const table = target.toLowerCase()
    const owner = owners.get(table)
    if (!owner || owner === file.path) continue
    if (table === 'operator_activity' && file.path.startsWith('server/store/activity/')) continue
    errors.push(file.path + ' directly accesses ' + table + ' owned by ' + owner)
  }
}

function violations(files: File[]) {
  const errors: string[] = []
  const storage = files.filter(file => file.path.startsWith('server/store/'))
  const owners = registrations(storage, errors)
  for (const file of files) {
    if (!file.path.startsWith('server/store/') && /['"](?:@electric-sql\/pglite|drizzle-orm)(?:\/|['"])/.test(file.source)) {
      errors.push(file.path + ' imports a database driver')
    }
    checkSql(file, owners, errors)
  }
  return errors
}

test('database adapters own their tables and expose operations, including for multi-owner workflows', () => {
  const files = ['modules', 'shared', 'web', 'server'].flatMap(sources)
  expect(violations(files)).toEqual([])
})

test('exposing tables directly, via an alias or as a default export breaks the boundary', () => {
  const path = 'server/store/owner.ts'
  for (const source of [
    "export const rows = pgTable('orders', {})",
    "import { pgTable as define } from 'drizzle-orm/pg-core'; const rows = define('orders', {}); export { rows as orders }",
    "const rows = db.pgTable('orders', {}); export default rows",
  ]) expect(violations([{ path, source }])).toEqual([path + ' exposes table rows'])
})

test('redeclaring another table, reading or writing it by name, and importing drivers in routes fail', () => {
  const owner = { path: 'server/store/orders.ts', source: "const rows = pgTable('orders', {})" }
  const path = 'server/store/other.ts'
  const targets = ['SELECT * FROM orders', 'UPDATE "orders"', 'DELETE FROM orders', 'INSERT INTO public.orders']
  for (const source of targets) expect(violations([owner, { path, source }])).toHaveLength(1)
  expect(violations([owner, { path, source: owner.source }])).toHaveLength(1)
  expect(violations([{ path: 'server/api.ts', source: "import('drizzle-orm')" }])).toHaveLength(1)
})
