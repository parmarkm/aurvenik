import { siteInputSchema } from './site'
import { activityNames, states, type Activity } from './siteOptions'
import { privatePrompt } from './staffPrompt'

export type SiteDraft = { code: string; location: string; stateCode: string; activities: Activity[] }

export function mentionsSite(text: string) {
  return /\bsites?\b/i.test(text.normalize('NFKC').replace(/_/g, ' '))
}

function stateCode(text: string) {
  const name = text.toLowerCase()
  return Object.entries(states).find(([code, label]) => code === text || label.toLowerCase() === name)?.[0] ?? ''
}

// An unknown activity requires clarification of the whole list. Never drop it silently.
function activities(text: string): Activity[] {
  const names = text.toLowerCase().replace(/cafe\b/g, 'café').split(/ *, *(?:and )?| (?:and|&) /)
  const keys = Object.keys(activityNames) as Activity[]
  const result = keys.filter(key => names.includes(activityNames[key].toLowerCase()))
  return result.length === names.length ? result : []
}

const action = /^(?:please )?(?:add|create|define) (?:an? )?(?:operating )?site\b(.*)$/iu
const compound = /\b(?:then|also|and (?:add|create|save|set|change|register|approve|link|confirm|print|order))\b/iu

export function sitePrompt(text: string): SiteDraft | undefined {
  if (text.length > 500 || /[\r\n;]|:\/\//u.test(text) || privatePrompt(text) || compound.test(text)) return
  const input = action.exec(text.trim().replace(/ +/g, ' ').replace(/\.$/, ''))
  if (!input) return
  const parts = input[1].split(/ (at|in|for)(?= |$)/iu)
  const code = siteInputSchema.shape.code.safeParse(parts[0])
  const fields = new Map<string, string>()
  for (let i = 1; i < parts.length; i += 2) {
    const key = parts[i].toLowerCase()
    fields.set(key, fields.has(key) ? '' : parts[i + 1].trim())
  }
  const location = fields.get('at') ?? ''
  return {
    code: code.data ?? '',
    location: /\bor\b|[?]/i.test(location) ? '' : location,
    stateCode: stateCode(fields.get('in') ?? ''),
    activities: activities(fields.get('for') ?? ''),
  }
}
