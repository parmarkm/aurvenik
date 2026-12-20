import { privatePrompt } from './staffPrompt'

// Preserve the operator's explanation, including case. Never treat a second command as a reason.
export function reviewReason(text: string) {
  if (text.length > 500 || /[;\r\n]/.test(text)) return
  const [request, reason, extra] = text.trim().replace(/ +/g, ' ').split(/ because /i)
  if (extra !== undefined || / because$/i.test(request)) return
  if (reason && (privatePrompt(reason) || /\b(?:then|also)\b|\band (?:add|record|sign|submit|approve|reject|save|close|confirm|dispatch|sell|charge|send|pay|start|mark|return|receive)\b/i.test(reason))) return
  return { request, reason }
}
