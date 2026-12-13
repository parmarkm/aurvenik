function validPlanNumber(value: number) {
  return Number.isInteger(value) && value > 0 && value <= 2_147_483_647
}

// The P prefix separates internal plan tickets from numeric product barcodes.
export function planCode(number: number): string {
  if (!validPlanNumber(number)) throw new RangeError('Invalid batch plan number.')
  return 'P' + String(number).padStart(6, '0')
}

export function planNumber(text: string): number | undefined {
  if (!/^[Pp][0-9]{6,10}$/.test(text)) return undefined
  const number = Number(text.slice(1))
  if (!validPlanNumber(number) || planCode(number) !== text.toUpperCase()) return undefined
  return number
}

// The operator supplies an exact internal ID. A request to print opens the
// saved plan for review and leaves delivery to the system print dialog.
export function requestedPlan(text: string) {
  const request = text.trim().toLowerCase().replace(/\s+/g, ' ').replace(/[.?]$/, '')
  const match = /^(?:please )?(?:show|find|open|view|print|reprint) (?:me )?(?:the )?(?:batch )?plan (p\d{6,10}|#?\d{1,10})$/.exec(request)
  if (!match) return undefined
  if (match[1].startsWith('p')) return planNumber(match[1])
  const number = Number(match[1].replace('#', ''))
  return validPlanNumber(number) ? number : undefined
}
