import { z } from 'zod'

export function line(limit: number) {
  return z.string().max(limit).regex(/^[^\p{Cc}\p{Cf}]*$/u, 'Use a single line of text.')
}

export function identifier(pattern: RegExp, message: string) {
  return z.string().toUpperCase().regex(pattern, message)
}

export const details = z.strictObject({
  abbreviation: line(32),
  cin: identifier(/^[LU]\d{5}[A-Z]{2}\d{4}[A-Z]{3}\d{6}$/, 'Check the 21-character CIN.'),
  pan: identifier(/^[A-Z]{5}\d{4}[A-Z]$/, 'Check the 10-character PAN.'),
  tan: identifier(/^[A-Z]{4}\d{5}[A-Z]$/, 'Check the 10-character TAN.'),
  nature: line(180),
  incorporationDate: z.iso.date('Enter a valid incorporation date.'),
  yearStart: z.string().regex(/^(0[1-9]|1[0-2])$/, 'Choose the first month of the financial year.'),
}).partial()
