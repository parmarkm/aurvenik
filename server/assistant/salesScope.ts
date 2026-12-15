function calendarDate(prompt: string) {
  const words = prompt.replace(/\d/g, ' ') // Allow both “14 Dec” and “14Dec”.
  return /\b(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i.test(words)
    || /\b(?:mon|tues?|weds?|thu|thurs?|fri|sat|sun)\b/i.test(words)
    || /\b(?:january|february|march|april|june|july|august|september|october|november|december)\b/i.test(words)
    || /\b(?:jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec)\b/i.test(words)
    // Keep “May I see today's sales?” available.
    || /\b(?:for|in|on|of|from) may\b|\b\d+[ -]?may\b|\bmay(?:[ -]?\d+| sales?)\b/i.test(prompt)
    || /\b\d{1,4}[./-]\d{1,2}\b|\b\d{4}\b|\b\d{1,2}(?:st|nd|rd|th)\b/i.test(prompt)
}

// Only the current trading day is available. Apply these checks to reports,
// never to receipt numbers, barcodes, prices or production dates.
export function otherPeriod(text: string) {
  const prompt = text.normalize('NFKC').replace(/\s+/g, ' ')
  return calendarDate(prompt)
    || /\b(?:yesterday|tomorrow|kal|parso|days|weekends?|weeks?|months?|quarters?|years?|ytd|mtd|qtd)\b/i.test(prompt)
    || /\b(?:last|prior|previous|next|past|since|between|ago|morning|afternoon|evening|night)\b/i.test(prompt)
    || /\b(?:hourly|weekly|monthly|quarterly|yearly|annual)\b/i.test(prompt)
    || /\b(?:\d+\s*)?(?:hours?|hrs?|minutes?|mins?|seconds?|secs?)\b|\b\d+[hm]\b/i.test(prompt)
    || /\b\d{1,2}:\d{2}\b|\b\d{1,2}\s*[ap]\.?m\b/i.test(prompt)
    || /कल|परसों|पिछल|घंट|मिनट|हफ्त|सप्ताह|महीन|साल/.test(prompt)
}

// The model must agree with the requested breakdown before we read sales.
export function salesReport(prompt: string) {
  const products = /\b(?:items?|products?)(?:wise)?\b|\bskus?\b|आइटम|उत्पाद|प्रोडक्ट/i.test(prompt)
  const report = /\b(?:sales?|sell|sold|revenue|income|turnover|takings|earn(?:ed)?|totals?|bikri|order count)\b/i.test(prompt)
    || /\b(?:number of|how many|completed|today['’]s) orders\b|\borders (?:today|completed)\b/i.test(prompt)
    || /\bhow much did we make\b|बिक्री/i.test(prompt)
    || (products && /\b(?:rank|top|best|qty|quantity|units?|pieces?)\b/i.test(prompt))
  if (report) return products ? 'sales.products.today' : 'sales.today'
}
