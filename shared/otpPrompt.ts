type Action = 'open' | 'enable' | 'disable' | 'configure'

// Only select a settings review. A gateway address, credential, phone or
// verification code never belongs to the proposal or to a model request.
export function otpPrompt(text: string): { action: Action } | undefined {
  if (text.length > 500 || /[;\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(text)) return
  const request = text.trim().toLowerCase().replace(/ +/g, ' ').replace(/^please /, '').replace(/[.!?]$/, '')
  if (/^(?:open|show|view) (?:the )?(?:customer )?otp settings$/.test(request)) return { action: 'open' }
  if (/^(?:configure|set up|edit) (?:the )?(?:customer )?otp gateway$/.test(request)) return { action: 'configure' }
  if (/^(?:enable|turn on) (?:customer )?otp$/.test(request)) return { action: 'enable' }
  if (/^(?:disable|turn off) (?:customer )?otp$/.test(request)) return { action: 'disable' }
}

// Claim incomplete and mixed requests before broader customer or staff
// actions. Reject pasted credentials even when a gateway label is missing.
export function mentionsOtpConfiguration(text: string) {
  const value = text.normalize('NFKC').replace(/\p{Cf}/gu, '').replace(/[_\s\p{Pd}]+/gu, ' ')
  return /\bo[ .]?t[ .]?p(?:s?\b|(?=\p{Nd}|gateway|token|key|url))/iu.test(value)
    || /\b(?:sms|verification|one ?time (?:pass ?word|code)) gateway\b/iu.test(value)
    || /\b(?:authorization|bearer|(?:gateway|sms) ?(?:url|token|api ?key|secret|credentials?))\b/iu.test(value)
}
