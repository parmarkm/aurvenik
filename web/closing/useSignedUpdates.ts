import { useCallback, useEffect, useState } from 'react'
import type { ClosingInput, ClosingView } from '../../shared/closing'
import { getClosing } from '../api'
import { useLiveUpdates } from '../useLiveUpdates'

// Share the stream with shortage review. Only a signed close can refresh automatically,
// so an update never replaces a draft or changes a submission under a signer's hand.
export function useSignedUpdates(input: ClosingInput | undefined, update: (data: ClosingView) => void) {
  const [revision, check] = useState(0)
  const [failed, setFailed] = useState('')
  const refresh = useCallback(() => check(value => value + 1), [])
  useLiveUpdates(refresh)
  useEffect(() => {
    if (!input) return
    let active = true
    getClosing('current', input.day).then(view => {
      if (!active) return
      setFailed('')
      if (view.recount || view.record?.input.id !== input.id) update(view)
    }).catch(() => { if (active) setFailed(input.id) })
    return () => { active = false }
  }, [input, revision, update])
  const warning = failed === input?.id ? 'Could not check for late sales. Refresh to check this close.' : ''
  return { warning, revision }
}
