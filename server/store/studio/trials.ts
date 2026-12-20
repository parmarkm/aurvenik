import { randomInt } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import type { StaffIdentity } from '../../../shared/staff'
import { StudioError } from '../../../shared/studio'
import { activeTrial as checkTrial, applyTrial, TrialError, type TrialAction, type TrialContext } from '../../../shared/trials'
import { project, type State } from './book'
import { verifyFiles } from './evidence'
import { acceptsMaterial, clearanceLots } from './link'
import { history } from './rows'
import { authorize, digest, type Reader } from './scope'
import { pinnedWorksheets } from './sources'

export async function activeTrial(tx: Reader, siteId: string, runId: string, user: StaffIdentity, code: string) {
  try {
    await authorize(tx, user, siteId)
    const state = project((await history(tx, siteId)).map(row => row.effect))
    const run = checkTrial(state.trials, siteId, runId, user)
    return acceptsMaterial(run, code)
  } catch (error) {
    if (error instanceof TrialError || error instanceof StudioError) return false
    throw error
  }
}

function updated<T extends { id: string }>(before: T[], after: T[]) {
  const prior = new Map(before.map(record => [record.id, record]))
  return after.filter(record => !isDeepStrictEqual(prior.get(record.id), record))
}

async function worksheetLookup(tx: Reader, siteId: string, state: State, change: TrialAction) {
  if (change.action !== 'recordObservation' || !change.observation.worksheet) return
  const run = state.trials.runs.find(row => row.id === change.runId)
  const card = state.references.find(row => row.id === run?.referenceId)
  if (!run || !card) throw new StudioError('Choose a trial with a pinned worksheet.', 409)
  const product = run.formula.productId
  const sheets = await pinnedWorksheets(tx, siteId, card, product)
  return (referenceId: string, productId: string) => referenceId === card.id && productId === product ? sheets : []
}

function resultId(action: TrialAction, operationId: string) {
  if ('runId' in action) return action.runId
  if ('releaseId' in action) return action.releaseId
  if (action.action === 'signReview') return action.reviewId
  return operationId
}

export async function apply(
  tx: Reader, state: State, siteId: string, actor: StaffIdentity, change: TrialAction, operationId: string, now: string,
) {
  const issues = await clearanceLots(tx, state, siteId, change)
  const worksheets = await worksheetLookup(tx, siteId, state, change)
  const { drafts, evidence, trials: prior } = state
  const context: TrialContext = { actor, siteId, now, operationId, drafts, evidence, digest, randomInt, worksheets, issues }
  const next = applyTrial(prior, change, context)
  await verifyFiles(tx, siteId, state, change)
  const trials = {
    runs: updated(prior.runs, next.runs),
    reviews: updated(prior.reviews, next.reviews),
    releases: updated(prior.releases, next.releases),
  }
  return { id: resultId(change, operationId), trials }
}
