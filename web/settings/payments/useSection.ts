import { useState } from 'react'
import type { paymentSettingsPrompt } from '../../../shared/paymentSettings/prompt'

export type PaymentSettingsIntent = NonNullable<ReturnType<typeof paymentSettingsPrompt>>

export function usePaymentSection() {
  const [panel, show] = useState<{ intent: PaymentSettingsIntent; key: number }>()
  const [busy, block] = useState(false)
  function open(intent?: PaymentSettingsIntent) {
    show(previous => intent ? { intent, key: (previous?.key ?? 0) + 1 } : undefined)
  }
  return { panel, open, busy, block }
}
