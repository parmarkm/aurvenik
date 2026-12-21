import { useEffect, useState, type ReactNode } from 'react'
import { Smartphone } from 'lucide-react'
import { request } from '../request'

const labels = {
  loading: 'Checking verification…',
  enabled: 'Verify phone',
  disabled: 'Verification off',
  unavailable: 'Verification unavailable',
}

// Check on entry to each step. No account or customer details are needed.
function useVerification() {
  const [status, set] = useState<keyof typeof labels>('loading')
  useEffect(() => {
    let current = true
    request<{ enabled: boolean }>('/api/customers/otp').then(result => {
      if (current) set(result.enabled === true ? 'enabled' : 'disabled')
    }).catch(() => {
      if (current) set('unavailable')
    })
    return () => { current = false }
  }, [])
  return status
}

export function VerifyButton({ open }: { open: () => void }) {
  const status = useVerification()
  return <button className="secondary" disabled={status !== 'enabled'} onClick={open}>
    <Smartphone size={18}/>{labels[status]}
  </button>
}

export function Availability({ children, back }: { children: ReactNode; back?: () => void }) {
  const status = useVerification()
  if (status === 'enabled') return children
  if (status === 'loading') return <p role="status">{labels.loading}</p>
  return <>
    <p className="workspace-status" role="status">
      {status === 'disabled' ? 'Phone verification is off.' : 'Phone verification is unavailable.'}
      {' '}You can continue without a code.
    </p>
    {back && <button className="customer-text" onClick={back}>Back to customer</button>}
  </>
}
