import { createCanvas } from '@napi-rs/canvas'
import type { StudioService } from '../server/ports/studio'
import type { StaffIdentity } from '../shared/staff'
import type { StudioChange } from '../shared/studio'
import { chefWeights, type ObservationInput } from '../shared/trials'
import { baker, owner, reviewer, studioInput } from './studioFixture'

export function operator(studio: StudioService, siteId: string) {
  let revision = 0
  async function save(user: StaffIdentity, change: StudioChange) {
    const receipt = await studio.save(studioInput(siteId, revision, change), user)
    revision = receipt.revision
    return receipt.id
  }
  return { save, read: () => studio.read(siteId, owner) }
}
export type Operator = ReturnType<typeof operator>

async function recordChecks({ save }: Operator, user: StaffIdentity, runId: string) {
  const safety = { allergens: true, lots: true, diet: true, separation: true, time: '10:00', temperature: '3 °C' }
  const ratings = Object.fromEntries(Object.keys(chefWeights).map(name => [name, 5]))
  const checks: ObservationInput[] = [
    { section: 'weighing', ingredientId: 'flour', result: 'Pass', actual: '500 mg' },
    { section: 'process', result: 'Pass', stepId: 'mix', actual: 'Smooth' },
    { section: 'measurements', result: 'Pass', actual: '20 cm' },
    { section: 'lots', result: 'Pass', safety, actual: 'Cleared' },
    { section: 'assessment', result: 'Pass', actual: 'Checked', ratings, designPass: true },
  ]
  for (const [i, observation] of checks.entries()) {
    await save(observation.safety ? owner : user, { action: 'recordObservation', runId, revision: i + 1, observation })
  }
}

async function views(op: Operator, user: StaffIdentity, runId: string) {
  const { trials, evidence } = await op.read()
  const { batchId } = trials.runs.find(run => run.id === runId)!
  const photos: string[] = []
  for (const angle of ['top', 'side', 'cut'] as const) {
    const image = createCanvas(10 + evidence.length + photos.length, 12)
    const data = image.toBuffer('image/png').toString('base64')
    photos.push(await op.save(user, {
      action: 'attachEvidence', runId, batchId, ruler: true, angle, data,
      type: 'image/png', source: 'Synthetic', caption: 'Practice ' + angle,
    }))
  }
  return photos
}

export async function confirmed(op: Operator, draftId: string, stage: 'T01' | 'T06' | 'T07') {
  const user = stage === 'T07' ? reviewer : baker
  const load = stage === 'T06' ? 'Full load' : 'Control'
  const runId = await op.save(user, {
    action: 'startTrial', draftId, draftRevision: 1, branch: 'A', stage, load, change: '',
  })
  const photos = await views(op, user, runId)
  await recordChecks(op, user, runId)
  await op.save(user, {
    action: 'recordDecision', runId, revision: 6, decision: {
      outcome: 'Pass', reason: 'Practice', next: 'Review', unaided: stage === 'T07', fullLoad: stage === 'T06',
    },
  })
  return { runId, photos }
}
