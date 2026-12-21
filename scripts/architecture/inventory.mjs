import { posix } from 'node:path'
import ts from 'typescript'
import { production } from '../compatibility/source.mjs'

function declaration(node) {
  const names = node.importClause?.namedBindings
  const list = names?.elements ?? node.exportClause?.elements
  const head = node.importClause?.name ? ['default'] : []
  if (names && ts.isNamespaceImport(names)) head.push('*')
  return {
    type: !!(node.isTypeOnly || node.importClause?.isTypeOnly || (list?.length && !head.length && list.every(e => e.isTypeOnly))),
    names: list ? head.concat(list.map(e => (e.propertyName ?? e.name).text)) : head.length ? head : ['*'],
    kind: ts.isExportDeclaration(node) ? 'export' : 'import',
  }
}

function dependency(node) {
  if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node) && node.moduleSpecifier) {
    return { spec: node.moduleSpecifier, ...declaration(node) }
  }
  if (ts.isImportTypeNode(node)) return { spec: node.argument.literal, kind: 'type', type: true, names: ['*'] }
  if (ts.isImportEqualsDeclaration(node)) return { spec: node.moduleReference.expression, kind: 'require', type: node.isTypeOnly, names: ['*'] }
  if (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword || node.expression.text === 'require')) {
    return { spec: node.arguments[0], kind: 'dynamic', type: false, names: ['*'] }
  }
}

function candidates(base) {
  return [base, base + '.ts', base + '.tsx', base + '/index.ts', base + '/index.tsx']
}

function resolve(files, path, spec) {
  if (spec.startsWith('@aurvenik/')) {
    const module = 'modules/' + spec.slice('@aurvenik/'.length) + '/index.ts'
    if (!files.has(module)) throw new Error(path + ' cannot resolve workspace module ' + spec)
    return module
  }
  if (!spec.startsWith('.')) return spec
  const base = posix.join(posix.dirname(path), spec).replace(/\.([cm]?)js$/, '.$1ts')
  if (/\.(css|png|svg|woff2)$/.test(base)) return
  const resolved = candidates(base).find(name => files.has(name))
  if (base === 'node_modules/tesseract-wasm/dist' && path.endsWith('.d.ts')) return 'tesseract-wasm/dist'
  if (base.startsWith('node_modules/') && base.endsWith('.wasm?url')) return base.slice('node_modules/'.length)
  if (!resolved) throw new Error(path + ' cannot resolve ' + spec)
  return resolved
}

function functionName(node) {
  const name = node.name ?? node.parent.name
  if (name) return name.getText()
  if (ts.isCallExpression(node.parent)) return node.parent.expression.getText().split('\n')[0].slice(0, 72) + ' callback'
  return ts.SyntaxKind[node.kind]
}

function inspect(path, files) {
  const source = ts.createSourceFile(path, files.get(path), ts.ScriptTarget.Latest, true)
  const functions = [], imports = [], exports = []
  function visit(node) {
    const line = () => source.getLineAndCharacterOfPosition(node.getStart()).line + 1
    if (ts.isFunctionLike(node) && node.body) functions.push({ name: functionName(node), line: line() })
    if (ts.isExportAssignment(node)) exports.push('default')
    if (ts.isExportDeclaration(node)) {
      exports.push(...(node.exportClause?.elements?.map(e => e.name.text) ?? ['*']))
    } else if (node.modifiers?.some(m => m.kind === ts.SyntaxKind.ExportKeyword)) {
      if (ts.isVariableStatement(node)) exports.push(...node.declarationList.declarations.map(d => d.name.getText()))
      else if (node.modifiers.some(m => m.kind === ts.SyntaxKind.DefaultKeyword)) exports.push('default')
      else exports.push(node.name?.getText() ?? 'default')
    }
    const ref = dependency(node)
    if (ref) {
      const { spec, ...edge } = ref
      if (!spec || !ts.isStringLiteralLike(spec)) throw new Error(path + ':' + line() + ' needs a literal module path')
      const target = resolve(files, path, spec.text)
      if (target) imports.push({ target, specifier: spec.text, ...edge, line: line() })
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
  return { functions, imports, exports }
}

export function inventory(files) {
  return new Map([...files.keys()].filter(production).sort().map(path => [path, inspect(path, files)]))
}

// Simulate Vite's extension search on case-insensitive volumes, even on Linux.
// Keep the historical inventory readable so we can compare earlier revisions.
export function portablePaths(graph) {
  const errors = []
  const folded = new Map()
  for (const path of graph.keys()) {
    const key = path.toLowerCase()
    if (folded.has(key)) errors.push(folded.get(key) + ' and ' + path + ' collide on a case-insensitive volume')
    folded.set(key, path)
  }
  for (const [path, file] of graph) {
    for (const { target, specifier, line } of file.imports) {
      if (!graph.has(target) || !specifier.startsWith('.')) continue
      const base = posix.join(posix.dirname(path), specifier).toLowerCase()
      const first = candidates(base).find(name => folded.has(name))
      if (first && folded.get(first) !== target) {
        errors.push(path + ':' + line + ' → ' + target + ' resolves to ' + folded.get(first) + ' on a case-insensitive volume')
      }
    }
  }
  return errors
}

export function cycles(graph) {
  const done = new Set(), stack = [], found = []
  function visit(path) {
    if (done.has(path)) return
    if (stack.includes(path)) return found.push([...stack.slice(stack.indexOf(path)), path])
    stack.push(path)
    for (const { target, type } of graph.get(path).imports) {
      if (!type && graph.has(target)) visit(target)
    }
    stack.pop()
    done.add(path)
  }
  for (const path of graph.keys()) visit(path)
  return found
}
