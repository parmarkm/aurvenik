import type { Formula, Ingredient } from './schema'

function transferProblem(lines: Ingredient[]) {
  const graph = new Map<string, string[]>()
  for (const line of lines) {
    if (!graph.has(line.component)) graph.set(line.component, [])
    if (line.transferFrom) graph.get(line.component)!.push(line.transferFrom)
  }
  const visited = new Set<string>(), active = new Set<string>()
  function visit(node: string): string | undefined {
    if (!graph.has(node)) return 'Transfer from missing component ' + node
    if (active.has(node)) return 'Circular transfer through ' + node
    if (visited.has(node)) return
    active.add(node)
    for (const parent of graph.get(node)!) {
      const issue = visit(parent)
      if (issue) return issue
    }
    active.delete(node)
    visited.add(node)
  }
  for (const node of graph.keys()) {
    const problem = visit(node)
    if (problem) return problem
  }
}

export function checkLinks({ sku, ingredients, steps, programme, loads }: Formula) {
  for (const rows of [ingredients, steps, programme.stages]) {
    if (new Set(rows.map(row => row.id)).size !== rows.length) return 'Repeated row, step or stage ID.'
  }
  if (new Set(loads).size !== loads.length) return 'Name each load separately.'
  const earlier = new Set<string>()
  for (const step of steps) {
    if (step.after.some(id => !earlier.has(id))) return 'Place dependencies before their steps.'
    earlier.add(step.id)
  }
  for (const line of ingredients) {
    if (line.stepId && !earlier.has(line.stepId)) return 'Choose an existing consuming step.'
    const path = [sku, ...line.source.map(p => p.sku)]
    if (new Set(path).size !== path.length) return 'Circular sub-recipe through ' + line.material
    if (line.transferFrom && line.code) return 'Internal transfers cannot charge another stock item.'
  }
  return transferProblem(ingredients)
}
