import { pair, type GuestPair } from './protocol'
import { canonical } from './guards'
import { assessmentBlockers, tastingBlockers } from './safety'
import type { TrialRun } from './types'
export { chefScore } from './score'

function median(values: number[]) {
  if (!values.length) return null
  const sorted = [...values].sort((a, b) => a - b)
  const half = (sorted.length - 1) / 2
  return (sorted[Math.floor(half)] + sorted[Math.ceil(half)]) / 2
}

function ingredients(run: TrialRun) {
  return canonical(run.formula.ingredients.map(line => ({
    component: line.component, material: line.material, code: line.code, quantity: line.quantity, unit: line.unit,
    grade: line.grade, condition: line.condition, supplier: line.supplier, substitute: line.substitute,
  })))
}

function sampleChecks(a: TrialRun, b: TrialRun) {
  const blockers: string[] = []
  if (a.id === b.id || a.batchId === b.batchId || a.branch !== 'A' || b.branch !== 'B' ||
    a.stage !== 'T03' || b.stage !== 'T03' || !a.comparisonId || a.comparisonId !== b.comparisonId) {
    blockers.push('Match separate T03 A and B batches in one comparison.')
  }
  if (a.siteId !== b.siteId || a.sku !== b.sku || a.formula.diet !== b.formula.diet ||
    a.formula.unitMg !== b.formula.unitMg || a.formula.portion !== b.formula.portion) {
    blockers.push('Keep site, SKU, diet, size and portion identical.')
  }
  if (ingredients(a) === ingredients(b)) blockers.push('Record the tested flavour substitution in the B formula.')
  for (const run of [a, b]) {
    for (const issue of tastingBlockers(run)) blockers.push(run.branch + ' · ' + issue)
  }
  return [...blockers, ...assessmentBlockers(b)]
}

function panelChecks(valid: GuestPair[], votes: number) {
  const blockers: string[] = []
  if (valid.length !== 12) blockers.push('Record exactly 12 valid pairs, including ties.')
  for (const first of ['A', 'B']) {
    if (valid.filter(p => p.first === first).length !== 6) blockers.push('Serve ' + first + ' first six times.')
  }
  if (votes < 8) blockers.push('B needs eight votes.')
  const liking = median(valid.map(p => p.liking))
  const familiarity = median(valid.map(p => p.familiarity))
  const seasoning = median(valid.map(p => p.seasoning))
  if (liking === null || liking < 4) blockers.push('Median liking must be at least 4.')
  if (familiarity === null || familiarity < 4) blockers.push('Median familiarity must be at least 4.')
  if (seasoning !== 3) blockers.push('Median seasoning must be 3.')
  return { liking, familiarity, seasoning, blockers }
}

export function evaluatePanel(pairs: GuestPair[], a: TrialRun, b: TrialRun) {
  const voters = new Set<string>()
  const votes = { A: 0, B: 0, tie: 0 }
  const valid = pairs.filter(p => {
    if (!pair.safeParse(p).success || !p.eligible) return false
    const guest = p.guest.trim().toLowerCase()
    if (voters.has(guest)) return false
    voters.add(guest)
    votes[p.vote]++
    return true
  })
  const { liking, familiarity, seasoning, blockers } = panelChecks(valid, votes.B)
  blockers.push(...sampleChecks(a, b))
  return { votes, valid: valid.length, liking, familiarity, seasoning, blockers, qualifies: !blockers.length }
}
