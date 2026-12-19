// Mapping is an Owner-only report. A prompt cannot supply assignments or approve a migration.
export function mappingPrompt(text: string): { action: 'previewMapping' } | undefined {
  if (/[\r\n]/u.test(text)) return
  const request = text.trim().replace(/ +/g, ' ')
  if (/^(?:please )?(?:preview|show) (?:the )?existing record mapping[?.]?$/i.test(request)) {
    return { action: 'previewMapping' }
  }
}

export function mentionsMapping(text: string) {
  return /\b(?:mappings?|(?:map|migrate|reassign) (?:(?:existing|historical|legacy) )?records?)\b/i
    .test(text.normalize('NFKC').replace(/[_\s-]+/g, ' '))
}
