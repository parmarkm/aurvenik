import { trialActionSchema, type Action, type TrialAction } from './actions'
import { panelReview, portionReview, recordDecision } from './decision'
import { activeTrial, checkRevision, ensure, openRun, requireBakery } from './guards'
import { recordObservation } from './observe'
import { annotate, promote } from './release'
import { propose, sign } from './review'
import { startTrial } from './start'
import type { TrialBook, TrialContext, TrialRun } from './types'

type RecordAction = Action<'recordDecision' | 'recordObservation' | 'evaluatePanel' | 'comparePortions'>

function update(book: TrialBook, action: RecordAction, ctx: TrialContext): TrialBook {
  const { siteId, actor } = ctx
  const own = action.action === 'recordDecision' || (action.action === 'recordObservation' && !action.observation.safety)
  const run = own ? activeTrial(book, siteId, action.runId, actor) : openRun(book, siteId, action.runId)
  checkRevision(run.revision, action.revision)
  let next: TrialRun
  switch (action.action) {
    case 'recordObservation': next = recordObservation(run, action.observation, ctx); break
    case 'recordDecision': next = recordDecision(book, run, action.decision, ctx); break
    case 'evaluatePanel': next = panelReview(book, run, action, ctx); break
    case 'comparePortions': next = portionReview(run, action, ctx); break
  }
  const runs = book.runs.map(r => r === run ? { ...next, revision: run.revision + 1 } : r)
  return { ...book, runs }
}

// The persistence owner holds the site lock and checks replay before invoking this operation.
export function applyTrial(book: TrialBook, input: TrialAction, ctx: TrialContext): TrialBook {
  requireBakery(ctx.actor)
  const parsed = trialActionSchema.safeParse(input)
  ensure(parsed.success, 'Check the required trial fields.')
  const action = parsed.data
  switch (action.action) {
    case 'startTrial':
    case 'forkTrial': return startTrial(book, action, ctx)
    case 'recordDecision':
    case 'recordObservation':
    case 'evaluatePanel':
    case 'comparePortions': return update(book, action, ctx)
    case 'prepareSop': return propose(book, action, ctx)
    case 'signReview': return sign(book, action, ctx)
    case 'promoteTrial': return promote(book, action, ctx)
    case 'reportDefect':
    case 'withdrawSop': return annotate(book, action, ctx)
  }
}
