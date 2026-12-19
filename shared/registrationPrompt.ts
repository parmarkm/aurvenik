import { siteInputSchema } from './site'

export type RegistrationDraft = {
  code: string
  status: 'registered' | 'unregistered' | ''
  gstin: string
  from: string
  through: string
}

// Protect even an incomplete request or a pasted identifier without its label.
export function mentionsRegistration(text: string) {
  const request = text.normalize('NFKC').replace(/\p{Cf}/gu, '').replace(/[_\s]+/g, ' ')
  const compact = request.replace(/[\s\p{P}]+/gu, '')
  return /\b(?:[ics]|ut)?g[.\s-]*s[.\s-]*t(?:in|n|\b|(?=\d))/i.test(request)
    || /\b(?:goods and services tax|tax registration|record site|registration number)\b/i.test(request)
    || /\d{2}[a-z]{5}\d{4}[a-z][a-z\d]{3}/i.test(compact)
}

const record = /^(?:please )?record site ([a-z0-9-]+) as (unregistered|registered)(?: with gstin ([a-z0-9]+))?(?: from (\d{4}-\d{2}-\d{2}))?(?: through (\d{4}-\d{2}-\d{2}))?$/i

// Shape a draft only. Saving rechecks the site, state, dates, GSTIN and competing periods.
export function registrationPrompt(text: string): RegistrationDraft | undefined {
  if (text.length > 500 || /[\r\n]/u.test(text)) return
  const match = record.exec(text.trim().replace(/ +/g, ' ').replace(/\.$/, ''))
  if (!match) return
  const [, site, value, gstin = '', from = '', through = ''] = match
  const status = value.toLowerCase() === 'registered' ? 'registered' : 'unregistered'
  if (status === 'unregistered' && gstin) return
  const code = siteInputSchema.shape.code.safeParse(site).data ?? ''
  return { code, status, gstin: gstin.toUpperCase(), from, through }
}
