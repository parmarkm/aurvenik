import { requestedPlan } from './planCode'
import { privatePrompt } from './staffPrompt'

type Stage = 'T01' | 'T02' | 'T03' | 'T04' | 'T05' | 'T06' | 'T07'

// Hints for the editor only. The operator still selects an authorized site,
// resolves ambiguous variants and confirms the exact revision and evidence.
export type TrialIntent = {
  action: 'previewReference' | 'commitReference' | 'getReference'
    | 'saveDraft' | 'previewPick' | 'saveProgramme' | 'attachEvidence'
    | 'startTrial' | 'recordObservation' | 'recordDecision' | 'forkTrial'
    | 'evaluatePanel' | 'comparePortions' | 'prepareSop' | 'signReview'
    | 'promoteTrial' | 'renderSop' | 'withdrawSop' | 'getProductionHistory' | 'reportDefect'
    | 'linkTrialIssue'
  productId?: string
  sku?: string
  section?: string
  name?: string
  diet?: 'eggless' | 'egg'
  grams?: number
  stage?: Stage
  version?: string
  release?: string
  reconcile?: boolean
  entry?: boolean
  clearance?: boolean
  materials?: boolean
}

function reference(text: string): TrialIntent | undefined {
  if (/^check (?:my |the )?r04 (?:upload|file)(?: for missing data)?$/i.test(text)) {
    return { action: 'previewReference' }
  }
  if (/^compare (?:the )?(?:full )?r04(?: package)? with (?:my |the )?sample$/i.test(text)) {
    return { action: 'previewReference', reconcile: true }
  }
  const prepare = /^prepare (?:the )?(?:four )?([a-z]\d{2})(?: variants)? for import$/i.exec(text)
  if (prepare) return { action: 'commitReference', productId: prepare[1].toUpperCase() }
  const open = /^(?:show|open) (?:the )?([a-z]\d{2})(?: ([a-z]+))? (?:reference|instructions)$/i.exec(text)
  if (open) return {
    action: 'getReference', productId: open[1].toUpperCase(), ...(open[2] && { section: open[2].toLowerCase() }),
  }
}

function draft(text: string): TrialIntent | undefined {
  const match = /^(?:start|create) (?:an? )?(?:(eggless|egg) )?(?:([1-9]\d{0,5}) ?g )?(?:([\p{L}][\p{L} '-]{0,69}) )?draft$/iu.exec(text)
  if (!match || /\b(?:and|then|also|approve|confirm|save|post|publish)\b/i.test(text)) return
  const [, diet, grams, name] = match
  if (!diet && !grams && !/^recipe$/i.test(name)) return
  return {
    action: 'saveDraft', ...(diet && { diet: diet.toLowerCase() as TrialIntent['diet'] }),
    ...(grams && { grams: Number(grams) }), ...(name && !/^recipe$/i.test(name) && { name }),
  }
}

function bySku(text: string): TrialIntent | undefined {
  const match = /^(.+) for ([a-z0-9_-]{1,64})$/i.exec(text)
  if (!match || !/[a-z]/i.test(match[2])) return
  const sku = match[2].toUpperCase()
  if (/^show (?:the )?raw (?:requirements|materials)$/i.test(match[1])) return { action: 'previewPick', sku }
  if (/^(?:show|open) (?:the )?current (?:kitchen )?sop$/i.test(match[1])) return { action: 'renderSop', sku }
  const start = /^prepare (?:a )?(t0[1-7])( control)?$/i.exec(match[1])
  if (start && (!start[2] || /^t01$/i.test(start[1]))) {
    return { action: 'startTrial', stage: start[1].toUpperCase() as Stage, sku }
  }
}

function formula(text: string): TrialIntent | undefined {
  const method = /^(?:review|prepare) (?:the )?([a-z]\d{2}) (?:equipment programme|oven steps)(?: for review)?$/i.exec(text)
  if (method) return { action: 'saveProgramme', productId: method[1].toUpperCase() }
  const photo = /^add (?:a )?(?:reference )?(?:picture|photo) to (?:this|the ([a-z]+)) step$/i.exec(text)
  if (photo) return { action: 'attachEvidence', ...(photo[1] && { section: photo[1].toLowerCase() }) }
  return draft(text) ?? bySku(text)
}

function record(text: string): TrialIntent | undefined {
  if (/^open safety clearance for this trial$/i.test(text)) {
    return { action: 'recordObservation', section: 'lots', clearance: true }
  }
  if (/^open trial costs$/i.test(text)) return { action: 'recordObservation', section: 'costs' }
  if (/^open trial worksheets$/i.test(text)) return { action: 'recordObservation', section: 'forms' }
  const step = /^open (?:the )?(?:timed|two-minute) ([a-z]+) check$/i.exec(text)
  if (step) return { action: 'recordObservation', section: step[1].toLowerCase() }
  const failed = /^record (?:a |the )?failed (?:([a-z]+) )?check and (?:propose a correction|prepare a revision)$/i.exec(text)
  if (failed) return { action: 'recordDecision', ...(failed[1] && { section: failed[1].toLowerCase() }) }
}

function execution(text: string): TrialIntent | undefined {
  if (/^match (?:a )?prior trial issue$/i.test(text)) return { action: 'linkTrialIssue' }
  const ledger = /^open trial materials for (v\d{3,})$/i.exec(text)
  if (ledger) return { action: 'linkTrialIssue', version: ledger[1].toUpperCase(), materials: true }
  const repeat = /^repeat (v\d{3,}) (?:at|for a) full load$/i.exec(text)
  if (repeat) return { action: 'forkTrial', version: repeat[1].toUpperCase(), stage: 'T06' }
  if (/^(?:explain whether|show why) b (?:qualifies|qualified) for a repeat$/i.test(text)) return { action: 'evaluatePanel' }
  if (/^review paired votes for a and b$/i.test(text)) return { action: 'evaluatePanel', entry: true }
  const sizes = /^compare (?:both|the two) ([a-z]\d{2}) sizes$/i.exec(text)
  if (sizes) return { action: 'comparePortions', productId: sizes[1].toUpperCase() }
  const portions = /^review ([a-z]\d{2}) portion comparison$/i.exec(text)
  if (portions) return { action: 'comparePortions', productId: portions[1].toUpperCase(), entry: true }
}

function kitchen(text: string): TrialIntent | undefined {
  if (/^what (?:blocks|is missing for) kitchen approval$/i.test(text)) return { action: 'prepareSop' }
  if (/^open (?:the )?quality review for this version$/i.test(text)) return { action: 'signReview' }
  const promote = /^prepare (?:version )?(v\d{3,}) for production approval$/i.exec(text)
  if (promote) return { action: 'promoteTrial', version: promote[1].toUpperCase() }
  if (/^(?:prepare withdrawal of|open withdrawal review for) this sop$/i.test(text)) return { action: 'withdrawSop' }
  const history = /^which trial produced (p\d{3,})$/i.exec(text)
  if (history) return { action: 'getProductionHistory', release: history[1].toUpperCase() }
  const defect = /^report (?:a )?defect in (?:this sop|(p\d{3,}))$/i.exec(text)
  if (defect) return { action: 'reportDefect', ...(defect[1] && { release: defect[1].toUpperCase() }) }
}

export function trialPrompt(value: string): TrialIntent | undefined {
  if (value.length > 500 || /[;\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(value) || privatePrompt(value)) return
  const text = value.trim().replace(/ +/g, ' ').replace(/^please /i, '').replace(/[.?]$/, '')
  return reference(text) ?? formula(text) ?? execution(text) ?? record(text) ?? kitchen(text)
}

// Keep partial, mixed and malformed private instructions local too. Preserve
// the separate stock issue, trial balance and legacy menu recipe commands.
export function mentionsTrials(value: string) {
  // Only exact batch ticket requests disambiguate P-prefixed numbers.
  if (requestedPlan(value)) return false
  const text = value.normalize('NFKC').replace(/\p{Cf}/gu, '').replace(/[\s_.-]+/g, ' ')
  return /\b(?:sops?|r04|na[a-z]\d{2}[a-z0-9]*|[vp]\d{3,}|t0\d|quality review|(?:production|kitchen) approval)\b/i.test(text)
    || /\b(?:prior trial issue|trial (?:costs?|worksheets?|materials?)|safety clearance|kitchen release|recipe (?:library|import))\b/i.test(text)
    || /\b(?:paired votes?|(?:blind|guest) panel|portion comparison)\b/i.test(text)
    || /\b(?:raw (?:requirements|materials) for|equipment programme|oven steps|for import|[a-z]\d{2} (?:[a-z]+ )?(?:sizes?|reference|instructions))\b/i.test(text)
    || /\b(?:eggless|egg|recipe|\d+ ?g)\b.*\bdraft\b|\b(?:picture|photo)\b.*\bstep\b/i.test(text)
    || /\b(?:(?:two minute|timed|failed) (?:[a-z]+ )?check|[ab] qualif\w*|which trial|recipe trials?|report (?:a )?defect)\b/i.test(text)
}
