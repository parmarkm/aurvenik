import ts from 'typescript'
import { posix } from 'node:path'

const root = process.cwd().replaceAll('\\', '/')
export const before = root + '/.compatibility-previous/'
export const after = root + '/.compatibility-current/'
const virtual = path => path.startsWith(before) || path.startsWith(after)
export const probe = '__aurvenik_compare_'

// A reference to T in one program tree is distinct from T in another.
// Let TypeScript bind corresponding type parameters as it compares generic signatures.
function genericProbe(statement, file) {
  if (!ts.isTypeAliasDeclaration(statement) && !ts.isInterfaceDeclaration(statement)) return ''
  if (!statement.typeParameters || !statement.name) return ''
  const name = statement.name.text
  const declarations = statement.typeParameters.map(p => p.getText(file)).join(', ')
  const parameters = statement.typeParameters.map(p => p.name.text).join(', ')
  return `\ndeclare function ${probe}${name}<${declarations}>(args: [${parameters}]): ${name}<${parameters}>\n`
}

function withProbes(path, source) {
  if (path.endsWith('.json')) return source
  // Relative dependency imports in ambient declarations need one extra parent in the virtual tree.
  if (path.endsWith('.d.ts')) return source.replaceAll('../node_modules/', '../../node_modules/')
  const file = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, false)
  return source + file.statements.map(s => genericProbe(s, file)).join('')
}

function tree(previous, current) {
  const files = new Map()
  const directories = new Set()
  for (const [base, sources] of [[before, previous], [after, current]]) {
    for (const [path, source] of sources) {
      files.set(base + path, withProbes(path, source))
      let dir = posix.dirname(base + path)
      while (dir.length > root.length) {
        directories.add(dir)
        dir = posix.dirname(dir)
      }
    }
  }
  return { files, directories }
}

function checkDiagnostics(errors) {
  if (!errors.length) return
  throw new Error(ts.formatDiagnostics(errors.slice(0, 8), {
    getCurrentDirectory: () => root,
    getCanonicalFileName: name => name,
    getNewLine: () => '\n',
  }))
}

export function compile(previous, current) {
  const config = ts.readConfigFile(root + '/tsconfig.json', ts.sys.readFile)
  if (config.error) checkDiagnostics([config.error])
  const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, root)
  checkDiagnostics(parsed.errors)
  const options = { ...parsed.options, strict: true, noUnusedLocals: false, noUnusedParameters: false }
  const { files, directories } = tree(previous, current)
  const host = ts.createCompilerHost(options)
  host.fileExists = path => virtual(path) ? files.has(path) : ts.sys.fileExists(path)
  host.readFile = path => virtual(path) ? files.get(path) : ts.sys.readFile(path)
  host.directoryExists = path => directories.has(path) || (!virtual(path) && ts.sys.directoryExists(path))
  const paths = [...files.keys()].filter(path => !path.endsWith('.json'))
  const program = ts.createProgram(paths, options, host)
  checkDiagnostics(program.getSyntacticDiagnostics())
  checkDiagnostics(program.getSemanticDiagnostics())
  return program
}
