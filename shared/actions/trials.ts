import { register, route } from '../../modules/operations/index'
import { mentionsTrials, trialPrompt } from '../trialPrompt'
import { definePack } from './contract'

const resolve = register('trials', trialPrompt, ({ action, entry, clearance, materials }) => {
  if (action === 'linkTrialIssue' && materials) return route('recipe', 'read')
  if (action === 'promoteTrial' || action === 'withdrawSop' || action === 'linkTrialIssue') return route('recipe', 'review', 'admin')
  if (action === 'commitReference' || action === 'prepareSop') return route('recipe', 'review', 'reviewStock')
  if (action === 'signReview' || clearance) return route('recipe', 'manual', 'reviewStock')
  if (action === 'evaluatePanel' || action === 'comparePortions') return route('recipe', entry ? 'manual' : 'read', 'reviewStock')
  if (['previewReference', 'attachEvidence', 'recordObservation'].includes(action)) return route('recipe', 'manual')
  if (['getReference', 'previewPick', 'renderSop', 'getProductionHistory'].includes(action)) return route('recipe', 'read')
  return route('recipe', 'review')
})

export const trials = definePack({
  owner: 'trials', workspace: 'Production',
  priority: [{ resolve }],
  routes: [],
  localOnly: [mentionsTrials],
  local: [
    ['trials.previewReference', 'recipe', 'production', 'manual', 'Check my R04 upload'],
    ['trials.commitReference', 'recipe', 'reviewStock', 'review', 'Prepare F01 for import'],
    ['trials.getReference', 'recipe', 'production', 'read', 'Open the F01 cream instructions'],
    ['trials.saveDraft', 'recipe', 'production', 'review', 'Start an eggless 500 g draft'],
    ['trials.previewPick', 'recipe', 'production', 'read', 'Show raw requirements for NAF01V5'],
    ['trials.saveProgramme', 'recipe', 'production', 'review', 'Review the L01 equipment programme'],
    ['trials.attachEvidence', 'recipe', 'production', 'manual', 'Add a picture to this step'],
    ['trials.startTrial', 'recipe', 'production', 'review', 'Prepare a T01 control for NAF01V5'],
    ['trials.linkTrialIssue', 'recipe', 'production', 'read', 'Open trial materials for V005'],
    ['trials.linkTrialIssue', 'recipe', 'admin', 'review', 'Match a prior trial issue'],
    ['trials.recordObservation', 'recipe', 'production', 'manual', 'Open the timed cream check'],
    ['trials.recordObservation', 'recipe', 'production', 'manual', 'Open trial worksheets'],
    ['trials.recordObservation', 'recipe', 'reviewStock', 'manual', 'Open safety clearance for this trial'],
    ['trials.recordObservation', 'recipe', 'production', 'manual', 'Open trial costs'],
    ['trials.recordDecision', 'recipe', 'production', 'review', 'Record a failed check and propose a correction'],
    ['trials.forkTrial', 'recipe', 'production', 'review', 'Repeat V005 at full load'],
    ['trials.evaluatePanel', 'recipe', 'reviewStock', 'read', 'Explain whether B qualifies for a repeat'],
    ['trials.evaluatePanel', 'recipe', 'reviewStock', 'manual', 'Review paired votes for A and B'],
    ['trials.comparePortions', 'recipe', 'reviewStock', 'read', 'Compare both C02 sizes'],
    ['trials.comparePortions', 'recipe', 'reviewStock', 'manual', 'Review C02 portion comparison'],
    ['trials.prepareSop', 'recipe', 'reviewStock', 'review', 'What blocks kitchen approval?'],
    ['trials.signReview', 'recipe', 'reviewStock', 'manual', 'Open quality review for this version'],
    ['trials.promoteTrial', 'recipe', 'admin', 'review', 'Prepare V005 for production approval'],
    ['trials.renderSop', 'recipe', 'production', 'read', 'Show the current SOP for NAF01V5'],
    ['trials.withdrawSop', 'recipe', 'admin', 'review', 'Prepare withdrawal of this SOP'],
    ['trials.getProductionHistory', 'recipe', 'production', 'read', 'Which trial produced P001?'],
    ['trials.reportDefect', 'recipe', 'production', 'review', 'Report a defect in this SOP'],
    ['trials.previewReference', 'recipe', 'production', 'manual', 'Compare R04 with my sample'],
  ],
})
