import { privatePrompt } from './staffPrompt'

export type CompanyDraft = { legalName: string; companyType: 'private-limited' | '' }

export function mentionsCompany(text: string) {
  const request = text.normalize('NFKC').replace(/[_\s-]+/g, ' ')
  return /\b(?:company|trading brand|link (?:the |my |our )?(?:current )?brand|legal (?:name|entity)|registered name|(?:private|pvt\.?) (?:limited|ltd))\b/i.test(request)
}

const create = /^(?:please +)?(?:set|record|register|create) +(?:the +)?legal +company(?: +name)?(?: +(?:to|as|called)(?: +(.+))?)?$/iu
const explicitType = /, *(?:a +)?private[ -]+limited +company\.?$/iu
const otherAction = /\b(?:and|then|also) +(?:set|add|use|save|change|link|create|update|print|order|confirm|submit)\b/iu

// A legal suffix in someone's name is not approval of a company type.
// An incomplete request opens the same review with the uncertain fields blank.
export function companyPrompt(text: string): CompanyDraft | undefined {
  if (text.length > 500 || /[\r\n;]|:\/\//u.test(text) || privatePrompt(text) || otherAction.test(text)) return
  const match = create.exec(text.trim())
  if (!match) return
  const value = match[1] ?? ''
  const legalName = value.replace(explicitType, '').trim()
  if (/\b(?:either|or|maybe)\b|[,?]|^(?:a )?private limited company\.?$/iu.test(legalName)) {
    return { legalName: '', companyType: '' }
  }
  return { legalName, companyType: explicitType.test(value) ? 'private-limited' : '' }
}
