export function intelligencePrompt(text: string) {
  const request = text.trim().replace(/ +/g, ' ')
  if (/^(?:(?:please )?(?:show|open|view|check|review) (?:me )?)?(?:background intelligence|production and material alerts|shift priorities)[.?]?$/i.test(request)) {
    return { brief: true }
  }
}

export function mentionsIntelligence(text: string) {
  return /\b(?:background\s+intelligence|production\s+and\s+material\s+alerts|shift\s+priorities)\b/i.test(text)
}
