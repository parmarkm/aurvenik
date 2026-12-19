// Format integer paise without floating-point rounding near the safe integer limit.
export function inr(paise: number | bigint) {
  const value = BigInt(paise)
  const magnitude = value < 0n ? -value : value
  const whole = (magnitude / 100n).toLocaleString('en-IN')
  return (value < 0n ? '−' : '') + '₹' + whole + '.' + String(magnitude % 100n).padStart(2, '0')
}
