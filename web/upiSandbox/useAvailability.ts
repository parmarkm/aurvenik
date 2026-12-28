import { useEffect, useState } from 'react'
import { available } from './api'

export function useSandboxAvailability(show: boolean) {
  const [enabled, set] = useState(false)
  useEffect(() => {
    if (!show) return
    let active = true
    available().then(result => { if (active) set(result.enabled) }).catch(() => { if (active) set(false) })
    return () => { active = false }
  }, [show])
  return show && enabled
}
