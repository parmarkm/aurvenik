import ts from 'typescript'
import { before, after } from './program.mjs'

// TypeScript may reject an identical generic conditional type defined twice in
// one program. Prove identity independently for static, project-local modules.
// An unresolved, external or computed import always needs the normal type check.
function directImports(checker, file) {
  const paths = []
  let complete = true
  function visit(node) {
    if (ts.isImportTypeNode(node) || ts.isImportEqualsDeclaration(node) || ts.isCallExpression(node) &&
        (node.expression.kind === ts.SyntaxKind.ImportKeyword || node.expression.text === 'require')) complete = false
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier) {
      const symbol = checker.getSymbolAtLocation(node.moduleSpecifier)
      const declarations = symbol?.declarations ?? []
      if (declarations.length !== 1 || !ts.isSourceFile(declarations[0])) complete = false
      else paths.push(declarations[0].fileName)
    }
    ts.forEachChild(node, visit)
  }
  visit(file)
  if (complete && !file.referencedFiles.length && !file.typeReferenceDirectives.length) return paths
}

export function identicalTree(program, path, seen = new Set()) {
  if (seen.has(path)) return true
  seen.add(path)
  const left = program.getSourceFile(before + path)
  const right = program.getSourceFile(after + path)
  if (!left || !right || left.text !== right.text) return false
  const checker = program.getTypeChecker()
  const old = directImports(checker, left)
  const next = directImports(checker, right)
  if (!old || !next || old.length !== next.length) return false
  return old.every((file, i) => {
    if (!file.startsWith(before)) return false
    const dependency = file.slice(before.length)
    return next[i] === after + dependency && identicalTree(program, dependency, seen)
  })
}
