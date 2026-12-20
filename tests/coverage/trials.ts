import { actions, controlled, type Routes } from './contract'

const preview = actions('trials', 'manual', 'trials.previewReference')
const reference = actions('trials', 'read', 'trials.getReference')
const kitchen = actions('trials', 'read', 'trials.renderSop', 'trials.getProductionHistory')
const evidence = actions('trials', 'manual', 'trials.attachEvidence')

export const trialRoutes: Routes = {
  'GET /api/studio': controlled('Choose a site and resolve any ambiguous variant, batch or release before review.',
    reference, kitchen, actions('trials', 'read', 'trials.previewPick', 'trials.evaluatePanel', 'trials.comparePortions')),
  'GET /api/studio/files/:id': controlled('The operator opens a private file or prints a selected kitchen copy.',
    reference, evidence, kitchen),
  'GET /api/studio/reference/:id': controlled('Open the selected guide and its original page map.', reference),
  'POST /api/studio/preview': controlled('The operator chooses the local file. Review counts and differences before import.', preview),
  'DELETE /api/studio/preview/:token': controlled('Cancel the private preview without importing any references.', preview),
  'PUT /api/studio': controlled('A person supplies files, measurements and attestations and confirms each reviewed change.',
    evidence, actions('trials', 'manual', 'trials.recordObservation', 'trials.signReview',
      'trials.evaluatePanel', 'trials.comparePortions'),
    actions('trials', 'review', 'trials.commitReference', 'trials.saveDraft', 'trials.saveProgramme', 'trials.startTrial',
      'trials.recordDecision', 'trials.forkTrial', 'trials.prepareSop', 'trials.promoteTrial', 'trials.withdrawSop',
      'trials.reportDefect', 'trials.linkTrialIssue')),
}
