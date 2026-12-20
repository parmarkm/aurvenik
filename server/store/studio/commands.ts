import type { PgliteDatabase } from 'drizzle-orm/pglite'
import type { StaffIdentity } from '../../../shared/staff'
import { StudioError, studioSchema, type StudioInput } from '../../../shared/studio'
import { TrialError } from '../../../shared/trials'
import { sessionCurrent } from '../../operator'
import { write } from '../activity/context'
import { project, type State } from './book'
import { saveDraft } from './drafts'
import { attach } from './evidence'
import { linkTrialIssue } from './link'
import type { Previews } from './preview'
import { append, history, lock, replay, type Effect } from './rows'
import { authorize, digest, requireAction, type Clock, type Writer } from './scope'
import { apply } from './trials'

function validate(input: StudioInput): StudioInput {
  const result = studioSchema.safeParse(input)
  if (!result.success) {
    const path = result.error.issues[0].path.join('.')
    throw new StudioError('Check the recipe details' + (path && ' at ' + path) + '.', 400)
  }
  return result.data
}

function fingerprint(input: StudioInput) {
  return digest(JSON.stringify(input, (_, item) => {
    if (item && typeof item === 'object' && !Array.isArray(item)) {
      return Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]]))
    }
    return item
  }))
}

async function stateFor(tx: Writer, input: StudioInput) {
  const { revision, change } = input
  const entries = await history(tx, input.siteId)
  // Another start does not change the pinned specification or parent. Both
  // intentional starts still receive separate versions under the same lock.
  const start = (action: string) => action === 'startTrial' || action === 'forkTrial'
  if (revision !== entries.length && !(revision < entries.length && start(change.action) &&
    entries.slice(revision).every(row => start(row.receipt.action)))) {
    throw new StudioError('Recipe records changed. Keep your edits and compare with the latest revision.', 409)
  }
  return project(entries.map(row => row.effect))
}

async function execute(
  tx: Writer, state: State, user: StaffIdentity, input: StudioInput, at: string, previews: Previews,
): Promise<Effect> {
  const { siteId, change, operationId: id } = input
  switch (change.action) {
    case 'commitReference': return previews.commit(tx, siteId, user.username, id, state, change, at)
    case 'saveDraft':
    case 'saveProgramme': return saveDraft(tx, state, siteId, user.username, change, id, at)
    case 'attachEvidence': return attach(tx, state, siteId, user, change, id, at)
    case 'linkTrialIssue': return linkTrialIssue(tx, state, siteId, user.username, change, at)
    default: return apply(tx, state, siteId, user, change, id, at)
  }
}

function published(effect: Effect) {
  const release = effect.trials?.releases.find(row => row.id === effect.id)
  if (!release) throw new StudioError('The release could not be verified.', 409)
  return {
    productionId: release.id, productionRevision: release.revision, sopId: release.sopId,
    selectedVersionId: release.review.selectedId,
  }
}

export async function save(db: PgliteDatabase, clock: Clock, previews: Previews, input: StudioInput, user: StaffIdentity) {
  const command = validate(input)
  const { operationId, siteId, change } = command
  const hash = fingerprint(command)
  const result = await write(db, async tx => {
    await lock(tx)
    await authorize(tx, user, siteId)
    requireAction(user, change)
    const saved = await replay(tx, operationId, user.username, hash)
    if (saved) return saved
    const state = await stateFor(tx, command)
    const at = clock().toISOString()
    const effect = await execute(tx, state, user, command, at, previews).catch(error => {
      if (error instanceof TrialError) throw new StudioError(error.message, error.statusCode)
      throw error
    })
    const release = change.action === 'promoteTrial' ? published(effect) : {}
    const receipt = { id: effect.id, operationId, at, revision: state.revision + 1, action: change.action, ...release }
    await append(tx, siteId, user.username, hash, receipt, effect)
    if (!sessionCurrent()) throw new StudioError('Sign in and review the recipe again.', 403)
    return receipt
  })
  previews.completed(change)
  return result
}
