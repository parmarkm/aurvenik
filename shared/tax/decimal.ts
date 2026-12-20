// Both rupees and percentage points use hundredths in the tax contract.
export function taxUnits(value: string): number | undefined {
  const parts = /^(\d+)(?:\.(\d{1,2}))?$/.exec(value.trim())
  if (!parts) return
  const amount = Number(parts[1] + (parts[2] ?? '').padEnd(2, '0'))
  if (Number.isSafeInteger(amount)) return amount
}

export function taxDecimal(units: number) {
  const value = BigInt(units)
  const abs = value < 0n ? -value : value
  return (value < 0n ? '-' : '') + String(abs / 100n) + '.' + String(abs % 100n).padStart(2, '0')
}
