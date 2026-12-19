// The brand is resolved from saved settings. A request cannot supply a name or company ID.
export function tradingBrandPrompt(text: string): 'link' | 'show' | undefined {
  if (/[\n\r]/u.test(text)) return
  const request = text.trim().replace(/ +/g, ' ').replace(/^please /iu, '')
  if (/^link (?:the )?current trading brand to (?:my|the) company\.?$/iu.test(request)) return 'link'
  if (/^(?:show )?which company runs this caf[eé][?.]?$/iu.test(request)) return 'show'
}

export function tradingBrandOperation(text: string) {
  const intent = tradingBrandPrompt(text)
  if (intent) return { action: intent === 'link' ? 'linkBrand' : 'showBrand' }
}
