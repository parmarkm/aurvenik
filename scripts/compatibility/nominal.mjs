import ts from 'typescript'
import { before, after } from './program.mjs'

function instanceFields(checker, node) {
  const symbol = checker.getSymbolAtLocation(node.name)
  return new Map(checker.getDeclaredTypeOfSymbol(symbol).getProperties().map(prop => [prop.name, prop]))
}

function pairFields(checker, original, current, pairs) {
  const updated = instanceFields(checker, current)
  for (const [name, left] of instanceFields(checker, original)) {
    const right = updated.get(name)
    const a = left.valueDeclaration
    const b = right?.valueDeclaration
    if (!a || !b || a.getSourceFile() !== original.getSourceFile() || b.getSourceFile() !== current.getSourceFile()) continue
    if (a.pos !== b.pos || a.end !== b.end || a.kind !== b.kind) continue
    if (!(ts.getCombinedModifierFlags(a) & ts.ModifierFlags.Private)) continue
    // Resolve each member against its OWN imported types before sharing any identities.
    const prior = checker.getTypeOfSymbol(left)
    const next = checker.getTypeOfSymbol(right)
    if (Boolean(prior.flags & ts.TypeFlags.Any) !== Boolean(next.flags & ts.TypeFlags.Any)) continue
    if (!checker.isTypeAssignableTo(prior, next) || !checker.isTypeAssignableTo(next, prior)) continue
    pairs.push({ right, a, b })
  }
}

function matchedFields(program, previous, current) {
  const pairs = []
  const checker = program.getTypeChecker()
  for (const [path, source] of previous) {
    if (!source.includes('private') || current.get(path) !== source) continue
    const left = program.getSourceFile(before + path)
    const right = program.getSourceFile(after + path)
    if (!left || !right || left.text !== right.text) continue
    for (const [i, node] of left.statements.entries()) {
      if (!ts.isClassDeclaration(node) || !node.name || node.heritageClauses) continue
      const other = right.statements[i]
      if (!ts.isClassDeclaration(other) || other.name?.text !== node.name.text) continue
      pairFields(checker, node, other, pairs)
    }
  }
  return pairs
}

// TS 5.9 compares private instance members by valueDeclaration identity. The two
// virtual roots create different objects for unchanged declarations. Only borrow
// this identity after ordinary diagnostics and both original member type checks.
// Keep private visibility, keyof, constructors and every signature intact.
export function compareNominal(program, previous, current, run) {
  const pairs = matchedFields(program, previous, current)
  try {
    for (const { right, a } of pairs) right.valueDeclaration = a
    return run()
  } finally {
    for (const { right, b } of pairs) right.valueDeclaration = b
  }
}
