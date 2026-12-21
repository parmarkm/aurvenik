import { useState } from 'react'
import type { otpPrompt } from '../../../shared/otpPrompt'

export type OtpIntent = NonNullable<ReturnType<typeof otpPrompt>>

// Only the requested panel belongs to navigation. Credentials live in the mounted editor.
export function useOtpSection() {
  const [panel, show] = useState<{ intent: OtpIntent; key: number }>()
  const [busy, block] = useState(false)
  function open(intent?: OtpIntent) {
    show(previous => intent ? { intent, key: (previous?.key ?? 0) + 1 } : undefined)
  }
  return { panel, open, busy, block }
}
