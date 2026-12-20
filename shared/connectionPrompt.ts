export type ConnectionAction = 'open' | 'enable' | 'disable' | 'connection' | 'model' | 'workflows'

// Connection details and keys belong in the protected fields. Only classify an exact, local request.
export function connectionPrompt(input: string): ConnectionAction | undefined {
  if (/[;\p{Cc}\p{Cf}]/u.test(input)) return
  const text = input.trim().toLowerCase().replace(/^please /u, '').replace(/[.!?]$/u, '')
  if (/^(?:configure ai|(?:open|show|view) (?:the )?ai settings)$/.test(text)) return 'open'
  if (text === 'enable ai') return 'enable'
  if (text === 'disable ai') return 'disable'
  if (text === 'test ai connection') return 'connection'
  if (text === 'test ai model') return 'model'
  if (/^test ai workflows?$/.test(text)) return 'workflows'
}
