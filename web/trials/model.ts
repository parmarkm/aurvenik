import type { TrialRun } from '../../shared/trials'
import type { StudioClient } from '../studioClient'

export type View = { client: StudioClient; run: TrialRun }
export type Intent = NonNullable<StudioClient['intent']>
export type Open = (run: TrialRun, tab?: Tab) => void
export const tabs = {
  chef: 'Chef view', record: 'Trial record', compare: 'Compare', panel: 'A/B panel',
  portions: 'Portions', decision: 'Outcome', fork: 'New version', prepare: 'Final SOP',
}
export type Tab = keyof typeof tabs
const targets: Partial<Record<Intent['action'], Tab>> = {
  forkTrial: 'fork', recordDecision: 'decision', evaluatePanel: 'panel', comparePortions: 'portions',
  prepareSop: 'prepare', signReview: 'prepare', promoteTrial: 'prepare',
}

export function initialTab(intent?: Intent) {
  if (intent?.action === 'linkTrialIssue') return 'record'
  if (intent?.action === 'recordObservation' && ['lots', 'forms', 'costs'].includes(intent.section ?? '')) return 'record'
  return intent && targets[intent.action] || 'chef'
}

export function matches(run: TrialRun, intent?: Intent) {
  if (intent?.version && run.version !== intent.version) return false
  if (intent?.sku && run.sku !== intent.sku) return false
  if (intent?.productId && run.formula.productId !== intent.productId) return false
  if (intent?.action === 'evaluatePanel') return run.stage === 'T03' && run.branch === 'B'
  return true
}

export function firstRun(runs: TrialRun[], intent?: Intent) {
  if (!intent || intent.action === 'startTrial') return
  if (intent.action === 'recordObservation' && intent.sku && !intent.version && !intent.section) return
  const choices = runs.filter(run => matches(run, intent))
  if (choices.length === 1) return choices[0].id
}

export function trialDate(iso: string) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date(iso))
}

export function runLabel(run: TrialRun) {
  return [run.version, run.stage, run.branch, run.chef, run.decision?.outcome ?? 'Pending'].join(' · ')
}

export function revise({ client, run }: View) {
  client.go('library', { action: 'saveDraft', sku: run.sku }, {
    formula: run.formula, parentTrialId: run.id, referenceId: run.referenceId,
    reason: run.decision?.next ?? '',
  })
}

export function canReview({ book: { actor } }: StudioClient) {
  return actor.role === 'admin' || actor.role === 'executive-chef'
}

export function actorCanRecord({ run, client }: View) {
  return !run.decision && client.book.actor.username === run.chef
}
