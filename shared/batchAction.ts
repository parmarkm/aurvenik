// An exact quantity and batch number can prefill an existing form.
// Only the form's confirmation is allowed to submit a stock change.
const patterns = [
  ['dispatch', /^(?:dispatch|send) (\d{1,3}) units? from batch #?(\d{1,10})(?: to (?:the )?outlet)?$/i],
  ['receive', /^receive (\d{1,3}) units? from batch #?(\d{1,10})$/i],
  ['request', /^request (\d{1,3}) units? from bakery batch #?(\d{1,10})$/i],
  ['output', /^record (\d{1,3}) (?:units?|packets?) (?:completed|produced) for batch #?(\d{1,10})$/i],
  ['waste', /^report (\d{1,3}) units? as waste from batch #?(\d{1,10})$/i],
] as const

export function batchAction(text: string) {
  const prompt = text.trim().replace(/\s+/g, ' ').replace(/[.]$/, '')
  for (const [action, pattern] of patterns) {
    const match = pattern.exec(prompt)
    if (!match) continue
    const quantity = Number(match[1])
    const number = Number(match[2])
    if (quantity > 0 && number > 0 && number <= 2_147_483_647) return { action, number, quantity }
  }
}

export type BatchAction = NonNullable<ReturnType<typeof batchAction>>
