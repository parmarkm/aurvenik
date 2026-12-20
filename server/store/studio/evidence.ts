import type { StaffIdentity } from '../../../shared/staff'
import { StudioError, type StudioChange } from '../../../shared/studio'
import { activeTrial } from '../../../shared/trials'
import { validateEvidence } from '../studioMedia'
import { retrieveAsset, storeAsset } from './assets'
import type { State } from './book'
import { effectAt } from './rows'
import { authorize, denied, type Reader, type Writer } from './scope'

type Attachment = Extract<StudioChange, { action: 'attachEvidence' }>

function checkTarget(state: State, siteId: string, user: StaffIdentity, target: Attachment) {
  const { runId, batchId, stepId, ruler, angle } = target
  if (!runId) {
    if (batchId || ruler || angle) throw new StudioError('Choose a trial for these batch details.', 400)
    return
  }
  const run = activeTrial(state.trials, siteId, runId, user)
  if (batchId !== run.batchId) throw new StudioError('Choose the exact physical batch.', 409)
  if (stepId && !run.formula.steps.some(step => step.id === stepId)) {
    throw new StudioError('Choose an existing step on this trial.', 409)
  }
  if (angle && target.type === 'application/pdf') throw new StudioError('Attach a photograph for this view.', 400)
}

export async function attach(
  tx: Writer, state: State, siteId: string, user: StaffIdentity, change: Attachment, id: string, at: string,
) {
  checkTarget(state, siteId, user, change)
  const derivative = await validateEvidence(change)
  const { data, type, caption, source, crop, runId, batchId, stepId, ruler, angle } = change
  const originalId = await storeAsset(tx, siteId, type, Buffer.from(data, 'base64'))
  const displayId = derivative ? await storeAsset(tx, siteId, 'image/jpeg', Buffer.from(derivative, 'base64')) : originalId
  const actor = user.username
  return { id, displayId, evidence: { id, originalId, type, caption, source, actor, at, crop, runId, batchId, stepId, ruler, angle } }
}

export async function file(tx: Reader, id: string, user: StaffIdentity) {
  const site = await authorize(tx, user)
  const handle = /^[0-9a-f]{64}$/.test(id) ? id : (await effectAt(tx, site.id, id))?.displayId
  if (!handle) denied()
  return retrieveAsset(tx, site.id, handle)
}

// The signatures cover all three batches. An intact metadata row cannot
// substitute for the private bytes of a signed file after a partial restore.
function signedFiles(state: State, reviewId: string) {
  const review = state.trials.reviews.find(row => row.id === reviewId)
  if (!review) throw new StudioError('Choose a pending SOP review.', 409)
  const batches = new Set([review.selectedId, ...review.supportingIds])
  const needed = new Set(review.approvedPhotos)
  if (review.attachmentId) needed.add(review.attachmentId)
  for (const file of state.evidence) {
    if (file.runId && batches.has(file.runId)) needed.add(file.id)
  }
  for (const run of state.trials.runs.filter(row => batches.has(row.id))) {
    for (const id of run.formula.photos) needed.add(id)
    for (const step of run.formula.steps) for (const id of step.photos) needed.add(id)
  }
  return needed
}

export async function verifyFiles(tx: Reader, siteId: string, state: State, change: StudioChange) {
  if (change.action !== 'signReview' && change.action !== 'promoteTrial') return
  const handles = new Map<string, string>()
  for (const id of signedFiles(state, change.reviewId)) {
    const row = await effectAt(tx, siteId, id)
    if (!row?.displayId || row.evidence?.id !== id) throw new StudioError('Restore the missing SOP attachment.', 409)
    const { originalId, type } = row.evidence
    handles.set(originalId, type)
    handles.set(row.displayId, type === 'application/pdf' ? type : 'image/jpeg')
  }
  for (const [handle, requiredType] of handles) await retrieveAsset(tx, siteId, handle, requiredType)
}
