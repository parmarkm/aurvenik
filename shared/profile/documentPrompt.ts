import { documentKinds } from './documents'
import type { ProfileIntent } from '../profilePrompt'

const kinds: Record<string, string> = {
  'director signature': 'Signature', 'payment qr': 'Payment QR', 'payment qr code': 'Payment QR',
  'company logo': 'Company logo', 'company seal': 'Company seal',
}

export function mentionsProfileDocument(text: string) {
  return /\b(?:documents?|certificates?|signatures?|seals?|payment qr|company logo|board resolution)\b/iu.test(text)
}

const extract = /^(?:extract|read|scan) (?:(?:the )?company (?:details|information) from )?(?:(?:the|this|our|an) )?(?:incorporation certificate|certificate of incorporation)$/iu

// The Owner must select the file locally. A prompt cannot supply a path, a document ID or any file contents.
export function documentPrompt(request: string): ProfileIntent | undefined {
  if (extract.test(request)) return { section: 'documents', action: 'show', filter: 'extract' }
  if (/^(?:show|list|view|edit) (?:the |our )?company documents?$/iu.test(request)) {
    return { section: 'documents', action: 'show' }
  }
  const add = /^(?:add|upload|attach) (?:a |the )?(.+)$/iu.exec(request)
  if (!add) return
  const key = add[1].toLowerCase()
  if (key === 'company document') return { section: 'documents', action: 'edit' }
  const named = documentKinds.find(kind => key === 'company document ' + kind.toLowerCase())
  const kind = named ?? (Object.hasOwn(kinds, key) ? kinds[key] : undefined)
  if (kind) return { section: 'documents', action: 'edit', values: { kind } }
}
