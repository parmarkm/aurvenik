import { categories } from './licences'
import type { ProfileIntent } from '../profilePrompt'
import { siteInputSchema } from '../site'

// Keep activity names distinct from explicit site codes. The report resolves ambiguity against saved sites.
function gstSite(target: string) {
  if (/^(?:the )?bakery$/iu.test(target)) return 'bakery'
  if (/^(?:the )?caf[eé]$/iu.test(target)) return 'cafe'
  const code = target.replace(/^(?:the )?site /iu, '')
  return siteInputSchema.shape.code.safeParse(code).data
}

function gst(request: string): ProfileIntent | undefined {
  const match = /^(?:which gstin applies to|show (?:the )?gstin for) (.+)$/iu.exec(request)
  if (!match) return
  const site = gstSite(match[1])
  if (site) return { section: 'licences', action: 'show', filter: 'gst', site }
}

function expiry(request: string): ProfileIntent | undefined {
  const match = /^(?:which|show) licen[cs]es (?:are )?expiring in (?:the )?next ([1-9]\d{0,2}) days?$/iu.exec(request)
  if (!match || Number(match[1]) > 365) return
  return { section: 'licences', action: 'show', filter: 'expiry', days: Number(match[1]) }
}

export function licencePrompt(request: string): ProfileIntent | undefined {
  if (/^(?:show|view|list|edit) (?:all )?(?:company )?(?:registrations|licen[cs]es?)$/iu.test(request)) {
    return { section: 'licences', action: 'show' }
  }
  if (/^(?:identify|show) missing statutory information(?: in (?:our |the )?company profile)?$/iu.test(request)) {
    return { section: 'licences', action: 'show', filter: 'gaps' }
  }
  if (/^add (?:a )?licen[cs]e$/iu.test(request)) return { section: 'licences', action: 'edit' }
  const target = /^add (?:an? )?(.+?) licen[cs]e$/iu.exec(request)?.[1].toLowerCase()
  const kind = categories.find(label => label.toLowerCase().replace(/ licence$/, '') === target)
  if (kind) return { section: 'licences', action: 'edit', values: { kind } }
  return gst(request) ?? expiry(request)
}
