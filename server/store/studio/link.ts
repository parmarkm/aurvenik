import { StudioError, type StudioChange } from '../../../shared/studio'
import { canIssue, type TrialAction, type TrialIssueSnapshot, type TrialRun } from '../../../shared/trials'
import { readSupply } from '../supplyRows'
import type { State } from './book'
import type { Reader } from './scope'

type Link = Extract<StudioChange, { action: 'linkTrialIssue' }>
type Entry = Awaited<ReturnType<typeof readSupply>>[number]

export function acceptsMaterial(run: TrialRun, code: string) {
  return canIssue(run) && !!code && run.formula.ingredients.some(line => line.code === code && !line.transferFrom)
}

// The original stock event remains authoritative, including after reconciliation.
// A matching label alone cannot identify a physical run.
export async function linkTrialIssue(
  tx: Reader, state: State, siteId: string, actor: string, { issueId, runId, reason }: Link, at: string,
) {
  const run = state.trials.runs.find(row => row.siteId === siteId && row.id === runId)
  const events = await readSupply(tx)
  const issue = events.find(row => row.siteId === siteId && row.operationId === issueId)
  if (!run || issue?.change.action !== 'issue') {
    throw new StudioError('Choose a trial and an issued lot at this bakery.', 409)
  }
  if (issue.change.runId || state.links.some(link => link.issueId === issueId)) {
    throw new StudioError('This issue already belongs to a trial. Check the saved link.', 409)
  }
  const { receiptId } = issue.change
  const lot = events.find(row => row.siteId === siteId && row.operationId === receiptId)?.change
  if (lot?.action !== 'delivery' || !acceptsMaterial(run, lot.code)) {
    throw new StudioError('Choose a matched material on an open trial before safety review.', 409)
  }
  return { id: runId, link: { issueId, runId, reason, actor, at } }
}

function reviewedLot(issue: Entry, lot?: Entry, close?: Entry): TrialIssueSnapshot {
  if (issue.change.action !== 'issue' || lot?.change.action !== 'delivery' || !lot.kind) {
    throw new StudioError('Resolve the lot identity before safety clearance.', 409)
  }
  if (close?.change.action !== 'reconcile') throw new StudioError('Reconcile every trial issue before safety clearance.', 409)
  if (close.change.cancelled) throw new StudioError('A cancelled trial issue cannot qualify for tasting.', 409)
  const { lot: label, code, expiry } = lot.change
  const { returned, discarded, safe } = close.change
  return {
    issueId: issue.operationId, receiptId: lot.operationId, reconciliationId: close.operationId,
    specId: lot.specId, lot: label, code, expiry, unit: lot.kind === 'ingredient' ? 'mg' : 'count',
    issued: issue.change.quantity, returned, discarded, safe,
    operator: issue.actor, issuedAt: issue.at, reconciledBy: close.actor, reconciledAt: close.at,
  }
}

export async function clearanceLots(tx: Reader, state: State, siteId: string, change: TrialAction) {
  if (change.action !== 'recordObservation' || !change.observation.safety || change.observation.result !== 'Pass') return
  const linked = new Set(state.links.filter(row => row.runId === change.runId).map(row => row.issueId))
  const events = (await readSupply(tx)).filter(row => row.siteId === siteId)
  const receipts = new Map(events.map(row => [row.operationId, row]))
  const returns = new Map<string, Entry>()
  for (const row of events) {
    if (row.change.action === 'reconcile') returns.set(row.change.issueId, row)
  }
  return events.flatMap(row => {
    if (row.change.action !== 'issue' || (row.change.runId !== change.runId && !linked.has(row.operationId))) return []
    return [reviewedLot(row, receipts.get(row.change.receiptId), returns.get(row.operationId))]
  })
}
