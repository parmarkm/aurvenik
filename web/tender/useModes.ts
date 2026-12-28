import { useEffect, useState } from 'react'
import { channelPayments, defaultPaymentPolicy, type ChannelPayments, type CounterPayments } from '../../shared/paymentSettings'
import type { Checkout } from '../../shared/contracts'
import { ApiError, request } from '../request'

export function useModes(service: Checkout['service']) {
  const [policy, set] = useState<ChannelPayments>()
  const [error, explain] = useState('')
  const [version, refresh] = useState(0)
  useEffect(() => {
    let active = true
    explain('')
    request<CounterPayments>('/api/payment-modes').then(value => {
      if (active) set(channelPayments(value, service))
    }).catch(cause => {
      if (!active) return
      // Older counter-only adapters never installed the optional settings module.
      if (cause instanceof ApiError && cause.status === 404) set(channelPayments(defaultPaymentPolicy(), service))
      else explain('Could not load payment methods. Check the counter connection.')
    })
    return () => { active = false }
  }, [service, version])
  return { policy, error, retry: () => refresh(n => n + 1) }
}
