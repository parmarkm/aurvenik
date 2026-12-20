import { shape, type Formula, type Programme } from './schema'
import { previewPick } from './pick'

function stageProblem(programme: Programme) {
  const counts = new Map<string, number>()
  if (programme.oven === 'Off' && programme.stages.length) return 'Remove heating stages before switching the oven off.'
  for (const stage of programme.stages) {
    if (stage.min > stage.max) return 'The last heating time cannot precede the first.'
    const count = (counts.get(stage.component) ?? 0) + 1
    if (count > 3 && programme.oven.includes('XEFR-06EU-ELRV')) return 'Use at most three cooking stages per cycle.'
    counts.set(stage.component, count)
  }
}

export const formulaSchema = shape.superRefine((formula, ctx) => {
  const problem = stageProblem(formula.programme)
  if (problem) ctx.addIssue({ code: 'custom', message: problem })
  try { previewPick(formula) }
  catch (error) { ctx.addIssue({ code: 'custom', message: (error as Error).message }) }
})

function equipmentBlockers(p: Programme) {
  const issues: string[] = []
  if (!p.oven || !p.proofer) issues.push('Specify machines or select Off')
  if (p.oven !== 'Off' && !p.stages.length) issues.push('Add heating stages')
  if (p.proofer !== 'Off' && !p.proof) issues.push('Set the proofing programme')
  p.stages.forEach((s, i) => {
    if (!s.min || !s.max) issues.push('Set stage ' + (i + 1) + ' duration separately from the first check')
  })
  return issues
}

export function trialBlockers(formula: Formula): string[] {
  const parsed = formulaSchema.safeParse(formula)
  if (!parsed.success) return parsed.error.issues.map(i => [i.path.join('.'), i.message].filter(Boolean).join(' · '))
  const f = parsed.data
  const issues: string[] = []
  if (!f.diet) issues.push('Specify dietary status')
  if (!f.unitMg) issues.push('Set unit weight')
  if (!f.ingredients.length || f.ingredients.some(line => !line.material)) issues.push('Complete material names and amounts')
  if (!f.steps.length || f.steps.some(s => !s.action)) issues.push('Complete the ordered method')
  if (!f.limits) issues.push('Enter safety limits')
  return [...issues, ...equipmentBlockers(f.programme)]
}
