import { blankStep } from './schema'

export function object(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value && !Array.isArray(value) ? value as Record<string, unknown> : {}
}

export function records(value: unknown) {
  return Array.isArray(value) ? value.map(object) : []
}

export function words(value: unknown): string {
  if (Array.isArray(value)) return value.map(words).join(', ')
  if (value && typeof value === 'object') {
    return Object.entries(value).filter(([, v]) => v != null).map(([k, v]) => k + ' · ' + words(v)).join('\n')
  }
  return String(value ?? '')
}

function narrative(part: unknown) {
  const section = object(part)
  return [section.basis, ...records(section.steps).map(s => [s.heading, s.instruction].filter(Boolean).join(' · ')),
    section.scalingNote, section.correctiveAction, section.cut].filter(Boolean).join('\n')
}

function method(data: Record<string, unknown>, diet: string) {
  const eggless = /eggless/i.test(diet)
  const methods = records(data.sourceMethods).filter(m => !(!eggless && /eggless/i.test(words(m.appliesTo))))
  if (!eggless && data.eggSponge) methods.unshift(object(data.eggSponge))
  if (!methods.length) methods.push(object(data.workflow))
  const steps = methods.flatMap((m, k) => records(m.steps).map((step, i) => ({
    ...blankStep('method-' + k + '-' + i), component: words(m.section ?? m.name ?? step.heading),
    action: [step.heading, step.instruction].filter(Boolean).join(' · '),
    check: words(m.testSample), target: words(m.basis),
  })))
  if (!data.cream) return steps
  const cream = object(data.cream)
  const rows = records(cream.steps).map((step, i) => ({
    ...blankStep('cream-' + i), component: words(cream.name ?? 'Cream'),
    action: [step.heading, step.instruction].filter(Boolean).join(' · '), check: words(cream.testSample),
    target: words(cream.basis),
  }))
  const assembly = steps.findIndex(s => /^(build the layers|assemble|fill the|stack|decorate)/i.test(s.action))
  steps.splice(assembly < 0 ? steps.length : assembly, 0, ...rows)
  return steps
}

export function instructions(data: Record<string, unknown>, diet: string) {
  const details = object(data.sourceDetails)
  const quality = records(object(data.quality).steps)
  const find = (pattern: RegExp) => words(quality.find(s => pattern.test(words(s.heading)))?.instruction)
  return {
    taste: words(object(object(data.brief).controlA).instruction),
    steps: method(data, diet), geometry: words(details.mould), allergens: words(details.toolsAndAllergens),
    design: narrative(data.design), finish: narrative(data.finish), acceptance: narrative(data.quality),
    packing: find(/pack/i), holding: find(/hold/i), dispatch: find(/handover/i),
    workingStock: words(data.additionalStockNoteForControl ?? object(data.setup).notice),
  }
}
