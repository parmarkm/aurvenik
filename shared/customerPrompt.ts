import { normalizePhone } from './customers'

export type CustomerIntent = {
  action: 'find' | 'create' | 'edit' | 'permissions' | 'history' | 'verify' | 'link' | 'unlink'
  phone?: string
}

type Action = CustomerIntent['action']

// These phrases only select a screen. A phone may prefill a private field.
// The operator still has to ask for permission and choose the exact profile.
const phrases: [Action, RegExp][] = [
  ['find', /^(?:find|look up|search for|show|open) (?:(?:a|the|this) )?(?:consenting )?customer(?: profile)?$/],
  ['find', /^(?:open|show|manage) customers$/],
  ['create', /^(?:add|create|register) (?:a )?(?:new )?customer(?: profile)?$/],
  ['edit', /^(?:edit|update|change) (?:this )?customer(?: profile| details| billing details| occasions)?$/],
  ['permissions', /^(?:review|edit|update|show) (?:this )?customer (?:permissions|consent|contact preferences)$/],
  ['history', /^(?:show|open|view) (?:this )?customer(?:['’]s)? (?:order|purchase) history$/],
  ['verify', /^(?:verify|confirm) (?:this )?customer(?:['’]s)? (?:phone|mobile)(?: number)?$/],
  ['verify', /^(?:verify customer|open customer verification)$/],
  ['link', /^(?:link|attach|add) (?:this )?customer to (?:this |the |current )?(?:order|cart|bill)$/],
  ['unlink', /^(?:unlink|remove) (?:this )?customer(?: from (?:this |the |current )?(?:order|cart|bill))?$/],
  ['unlink', /^(?:continue|checkout|check out) as (?:a )?walk[ -]?in$/],
]

// Erasure is a separate Owner review. Do not prefill an identifier or
// accept an approval, reason or second instruction from a prompt.
export function erasurePrompt(text: string): boolean {
  if (text.length > 500 || /[;\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(text)) return false
  return /^(?:please )?(?:review customer erasure|erase customer profile)[?.!]?$/i.test(text.trim().replace(/ +/g, ' '))
}

export function customerPrompt(text: string): CustomerIntent | undefined {
  if (text.length > 500 || /[;\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(text)) return
  const request = text.trim().toLowerCase().replace(/ +/g, ' ').replace(/^please /, '').replace(/[?.]$/, '')
  const match = /^(.+?)(?: (?:by |with |for )?(?:(?:phone|mobile)(?: number)? )?(\+?[\d(][\d ().-]*\d))?$/.exec(request)
  if (!match) return
  const action = phrases.find(([, phrase]) => phrase.test(match[1]))?.[0]
  if (!action) return
  if (!match[2]) return { action }
  if (action === 'unlink') return
  const phone = normalizePhone(match[2])
  if (phone) return { action, phone }
}

// A code may come before or after its label and be pasted digit by digit.
// A product's short code is a separate POS identifier.
function verificationDigits(text: string) {
  const cues = text.replace(/\b(?:short|product|item|batch|hsn|sac|postal) code\b/giu, ' ')
  return /(?:^|[^\p{L}])(?:verification|verify|sms|code)(?!\p{L})/iu.test(cues)
    && /(?:^|[^\p{Nd}])\p{Nd}(?:[\s\p{P}\p{S}]*\p{Nd}){5}(?!\p{Nd})/u.test(text)
}

// Claim even incomplete and mixed requests before any broader parser. No code
// or consent statement in a prompt can trigger verification or a change.
export function mentionsCustomer(value: string) {
  const text = value.normalize('NFKC').replace(/\p{Cf}/gu, '').replace(/[_\s\p{Pd}]+/gu, ' ').trim()
  return /\b(?:customers?|walk ?in|true ?caller|marketing consent|campaign permissions?)(?:\b|(?=\p{Nd}))/iu.test(text)
    || /\b(?:o[ .]?t[ .]?ps?|one ?time (?:pass ?word|code|passcode|pin)|verification number)(?:\b|(?=\p{Nd}))/iu.test(text)
    || /\b(?:my|sms|verify|enter|use|verification|confirmation|security) code(?:\b|(?=\p{Nd}))/iu.test(text)
    || /^(?:please )?(?:verify |confirm |use |code(?: is)?[ :#]*)?\+?\p{Nd}(?:[ .]?\p{Nd}){3,14}[!?.]?$/iu.test(text)
    || verificationDigits(text)
}
