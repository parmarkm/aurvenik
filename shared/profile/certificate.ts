import type { Fields } from '../profile'
import { details } from './details'

const labelled = {
  name: /^(?:(?:legal )?company name|name of (?:the )?company|legal name)\b/i,
  cin: /^(?:cin|corporate (?:identification|identity) number)\b(?: \(cin\))?/i,
  pan: /^(?:pan|permanent account number)\b(?: \(pan\))?/i,
  tan: /^(?:tan|tax deduction (?:and collection )?account number)\b(?: \(tan\))?/i,
  incorporationDate: /^(?:date of incorporation|incorporation date)\b/i,
}

export type CertificateResult = { values: Fields } | { error: string }

function normalize(text: string) {
  return text.normalize('NFKC').trim().replace(/\s+/g, ' ').toUpperCase()
}

function calendarDate(text: string) {
  const match = /^(\d{1,2})([./-])(\d{1,2})\2(\d{4})$/.exec(text)
  if (!match) return text
  const [, day, , month, year] = match
  return [year, month.padStart(2, '0'), day.padStart(2, '0')].join('-')
}

function readLine(text: string) {
  const line = text.replace(/^THE /, '')
  for (const [key, pattern] of Object.entries(labelled)) {
    const label = pattern.exec(line)
    if (!label) continue
    const rest = line.slice(label[0].length).trim()
    const value = rest.replace(/^(?:of (?:the )?company )?(?:is\b|[:=–-])\s*/i, '')
    return { key, value: key === 'incorporationDate' ? calendarDate(value) : value }
  }
}

// A common certificate sentence may wrap over several lines. Match only its explicit company clause.
function certificateLines(text: string) {
  const lines = text.split(/\r\n?|\n/).map(normalize)
  const clauses = /\bI HEREBY CERTIFY THAT (.{1,200}?) IS INCORPORATED\b/g
  for (const match of normalize(text).matchAll(clauses)) lines.push('COMPANY NAME: ' + match[1])
  return lines
}

// Only explicit fields participate. Free text and instructions in a scan have no authority.
export function certificate(text: string, legalName: string, original: Fields): CertificateResult {
  const fields: Fields = {}
  for (const line of certificateLines(text)) {
    const field = readLine(line)
    if (!field) continue
    const { key, value } = field
    if (!value) return { error: 'A labelled value is unreadable. Check the certificate and enter the details manually.' }
    if (fields[key] && fields[key] !== value) return { error: 'Conflicting values in the certificate. Review it manually.' }
    fields[key] = value
  }
  const { name, ...values } = fields
  if (name && name !== normalize(legalName)) return { error: 'The company name does not match the saved legal name.' }
  const checked = details.safeParse(values)
  if (!checked.success) return { error: checked.error.issues[0].message + ' Review the certificate manually.' }
  if (!Object.keys(values).length) return { error: 'No labelled company identifiers or incorporation date found.' }
  for (const [key, value] of Object.entries(values)) {
    if (original[key] && original[key] !== value) return { error: 'Certificate details conflict with the saved profile. Review manually.' }
  }
  if (!name && !(original.cin && original.cin === values.cin)) {
    return { error: 'Cannot match the company. Check the legal name and CIN and enter details manually.' }
  }
  return { values }
}
