import { privatePrompt } from './staffPrompt'
import type { Duty } from './workforce'

export type WorkforceIntent = {
  action: 'list' | 'add' | 'edit' | 'access' | 'mapping' | 'history' | 'link' | 'assign' | 'retire' | 'restore'
  code?: string
  name?: string
  job?: string
  username?: string
  bakeryCode?: string
  outletCode?: string
  duties?: Duty[]
  recipeTrial?: boolean
}

// Incomplete requests and unsupported payroll questions also stay off the provider.
export function mentionsWorkforce(value: string) {
  const text = value.normalize('NFKC').replace(/\p{Cf}/gu, '').replace(/[\s_.-]+/g, ' ')
  return /\b(?:employees?(?: ?id| ?code)?|employment|personnel|work ?force|human resources?|h ?r)(?:\b|(?=\d))/i.test(text)
    || /\b(?:duties|duty|job title|map (?:bakery|outlet)|pay ?roll|pay ?slips?|salar(?:y|ies)|wages?)\b/i.test(text)
    || /\b(?:compensation|bank details|aadhaar|uan|attendance)\b/i.test(text)
}

function lookup(text: string): WorkforceIntent | undefined {
  if (/^(?:show|open|list|manage|summari[sz]e) (?:the )?(?:employees|workforce|employee register)$/i.test(text)) {
    return { action: 'list' }
  }
  if (/^(?:show|open|view) (?:the )?employee history$/i.test(text)) return { action: 'history' }
  const access = /^(?:show|explain|review) (?:access for employee|employee access) ([a-z0-9][a-z0-9-]{0,19})$/i.exec(text)
  if (access) return { action: 'access', code: access[1].toUpperCase() }
}

function mapping(text: string): WorkforceIntent | undefined {
  if (/^map employee sites$/i.test(text)) return { action: 'mapping' }
  const pair = /^map bakery ([a-z0-9-]{2,12}) and outlet ([a-z0-9-]{2,12})$/i.exec(text)
  if (pair) return { action: 'mapping', bakeryCode: pair[1].toUpperCase(), outletCode: pair[2].toUpperCase() }
  const single = /^map (bakery|outlet) ([a-z0-9-]{2,12})$/i.exec(text)
  if (!single) return
  const code = single[2].toUpperCase()
  return single[1].toLowerCase() === 'bakery' ? { action: 'mapping', bakeryCode: code } : { action: 'mapping', outletCode: code }
}

function person(text: string): WorkforceIntent | undefined {
  if (/^(?:add|create) employee$/i.test(text)) return { action: 'add' }
  const match = /^(add|create|edit|retire|restore) employee ([a-z0-9][a-z0-9-]{0,19})(?: named (.+?) as (.+))?$/i.exec(text)
  if (!match) return
  const action = match[1].toLowerCase()
  const code = match[2].toUpperCase()
  if (action === 'retire' || action === 'restore') return match[3] ? undefined : { action, code }
  const draft = action === 'edit' ? 'edit' : 'add'
  if (!match[3]) return { action: draft, code }
  if (match[3].length > 80 || match[4].length > 60) return
  const fields = match.slice(3)
  if (fields.some(field => !/^\p{L}[\p{L}\p{M} .’'-]+$/u.test(field) || /\b(?:then|and|as|save|approve|confirm)\b/i.test(field))) return
  return { action: draft, code, name: match[3], job: match[4] }
}

function link(text: string): WorkforceIntent | undefined {
  const match = /^link employee ([a-z0-9][a-z0-9-]{0,19}) to ([a-z0-9][a-z0-9_.-]{0,47})$/i.exec(text)
  if (match && match[2].toLowerCase() !== 'local-demo') {
    return { action: 'link', code: match[1].toUpperCase(), username: match[2].toLowerCase() }
  }
}

const dutyNames = new Map<string, Duty>([
  ['material receipt', 'materialReceipt'], ['product receipt', 'productReceipt'], ['dispatch', 'dispatch'],
  ['bakery review', 'bakeryReview'], ['outlet review', 'outletReview'],
  ['receive materials', 'materialReceipt'], ['receive products', 'productReceipt'], ['dispatch products', 'dispatch'],
  ['review bakery shortages', 'bakeryReview'], ['review outlet shortages', 'outletReview'],
])

function assignment(text: string): WorkforceIntent | undefined {
  const match = /^set duties for employee ([a-z0-9][a-z0-9-]{0,19}) to (.+)$/i.exec(text)
  if (!match) return
  const duties: Duty[] = []
  let recipeTrial = false
  const description = match[2].toLowerCase()
  for (const item of description === 'none' ? [] : description.split(/, ?| and /)) {
    if (item === 'recipe trials' && !recipeTrial) {
      recipeTrial = true
      continue
    }
    const duty = dutyNames.get(item)
    if (!duty || duties.includes(duty)) return
    duties.push(duty)
  }
  return { action: 'assign', code: match[1].toUpperCase(), duties, ...(recipeTrial && { recipeTrial }) }
}

export function workforcePrompt(value: string): WorkforceIntent | undefined {
  if (value.length > 500 || /[;\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(value)) return
  const request = value.trim().replace(/ +/g, ' ').replace(/^please /i, '')
  // Recognize only this one duty toggle before the wider account-change guard.
  const toggle = /^(enable|disable) recipe trials for employee ([a-z0-9][a-z0-9-]{0,19})[?.]?$/i.exec(request)
  if (toggle && !privatePrompt(toggle[2])) {
    return { action: 'assign', code: toggle[2].toUpperCase(), recipeTrial: /^enable$/i.test(toggle[1]) }
  }
  if (privatePrompt(value)) return
  // A final period can be part of the linked username.
  if (/^link employee /i.test(request)) return link(request)
  const text = request.replace(/[?.]$/, '')
  return lookup(text) ?? mapping(text) ?? person(text) ?? assignment(text)
}
