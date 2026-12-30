import { useRef, useState } from 'react'
import { useLeaveWarning } from './useLeaveWarning'

export function useBooksGuard() {
  const previewSale = useRef<(() => void) | undefined>(undefined)
  const [dirty, mark] = useState(false)
  const [busy, block] = useState(false)
  const [editor, reset] = useState(0)
  const pending = dirty || busy
  useLeaveWarning(pending)

  function leave() {
    if (busy) return false
    if (!dirty) return true
    if (!window.confirm('Discard unsaved changes?')) return false
    // A replacement prompt may open the same workspace. Drop the previous approval first.
    mark(false)
    reset(current => current + 1)
    return true
  }

  return { mark, block, pending, busy, leave, editor, previewSale }
}
