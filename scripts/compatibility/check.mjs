import ts from 'typescript'
import { compareNominal } from './nominal.mjs'
import { identicalTree } from './identical.mjs'
import { production } from './source.mjs'
import { before, after, compile, probe } from './program.mjs'

function exportsOf(program, path) {
  const checker = program.getTypeChecker()
  const file = program.getSourceFile(path)
  if (!file) return new Map()
  const module = checker.getSymbolAtLocation(file)
  if (!module) return new Map()
  const entries = new Map()
  for (const symbol of checker.getExportsOfModule(module)) {
    const alias = symbol.flags & ts.SymbolFlags.Alias
    const target = alias ? checker.getAliasedSymbol(symbol) : symbol
    const typeOnly = alias && checker.getTypeOnlyAliasDeclaration(symbol)
    const value = !typeOnly && Boolean(target.flags & ts.SymbolFlags.Value)
    const type = Boolean(target.flags & ts.SymbolFlags.Type)
    entries.set(symbol.name, { target, value, type })
  }
  return entries
}

// P02-A moves v0.1.77's raw Drizzle table handles behind their owning stores.
// Only actual pgTable declarations in that revision qualify, including aliases.
// Read and write operations in the same files still have to match.
function privateTable(path, target) {
  if (!path.startsWith('server/store/')) return false
  const node = target.valueDeclaration
  if (!node || !ts.isVariableDeclaration(node)) return false
  const call = node.initializer
  return call && ts.isCallExpression(call) && call.expression.getText() === 'pgTable'
}

function declaredType(checker, symbol) {
  const declaration = symbol.declarations?.find(d =>
    (ts.isTypeAliasDeclaration(d) || ts.isInterfaceDeclaration(d)) && d.typeParameters)
  if (!declaration) return checker.getDeclaredTypeOfSymbol(symbol)
  const name = probe + declaration.name.text
  const signature = checker.resolveName(name, declaration, ts.SymbolFlags.Value, false)
  if (!signature) throw new Error(`Missing generic contract probe for ${symbol.name}`)
  return checker.getTypeOfSymbol(signature)
}

function assignable(checker, source, target) {
  if ((source.flags & ts.TypeFlags.Any) && !(target.flags & ts.TypeFlags.Any)) return false
  return checker.isTypeAssignableTo(source, target)
}

function difference(checker, old, next) {
  if (!next) return 'removed export'
  if (old.value) {
    if (!next.value) return 'removed runtime value'
    const from = checker.getTypeOfSymbol(next.target)
    const to = checker.getTypeOfSymbol(old.target)
    if (!assignable(checker, from, to)) return 'incompatible value or call signature'
  }
  if (old.type) {
    if (!next.type) return 'removed type'
    const a = declaredType(checker, old.target)
    const b = declaredType(checker, next.target)
    if (!assignable(checker, a, b) || !assignable(checker, b, a)) return 'incompatible type'
  }
}

export function check(previous, current, { migrateTables = false } = {}) {
  const program = compile(previous, current)
  return compareNominal(program, previous, current, () => compare(program, previous, migrateTables))
}

function compare(program, previous, migrateTables) {
  const result = { files: 0, values: 0, types: 0, privateTables: 0, errors: [] }
  for (const path of previous.keys()) {
    if (!production(path)) continue
    result.files++
    const next = exportsOf(program, after + path)
    for (const [name, old] of exportsOf(program, before + path)) {
      if (migrateTables && privateTable(path, old.target)) {
        result.privateTables++
        continue
      }
      if (old.value) result.values++
      if (old.type) result.types++
      const reason = difference(program.getTypeChecker(), old, next.get(name))
      if (reason === 'incompatible value or call signature' && identicalTree(program, path)) continue
      if (reason) result.errors.push(`${path}#${name} — ${reason}`)
    }
  }
  return result
}
