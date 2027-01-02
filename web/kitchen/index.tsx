import { useState } from 'react'
import { CookingPot } from 'lucide-react'
import { kitchenAllowed } from '../../shared/kitchen/progress'
import { kitchenPrompt } from '../../shared/kitchen/prompt'
import { useStaff } from '../StaffGate'
import { Queue, type Intent } from './Queue'

// Keep the existing Dashboard route and its live refresh signal. Nothing is
// read on the sales screen, or until an authorized operator opens the queue.
export function useKitchen(revision: number) {
  const { user, scope } = useStaff()
  const [view, show] = useState<{ intent: Intent; id: number }>()
  const allowed = (action: Intent['action']) => !!user && !scope?.blocked && kitchenAllowed(user.role, action)
  const open = (intent: Intent) => show(current => ({ intent, id: (current?.id ?? 0) + 1 }))

  function submit(text: string) {
    const intent = kitchenPrompt(text)
    if (!intent) return
    if (!allowed(intent.action)) return 'Your current assignment does not allow this kitchen action.'
    open(intent)
    return ''
  }

  const toggle = () => view ? show(undefined) : open({ action: 'queue' })
  const visible = allowed('queue')
  return {
    submit,
    button: visible && <button className="order-toggle" aria-expanded={!!view} onClick={toggle}>
      <CookingPot size={17}/>Kitchen queue
    </button>,
    panel: visible && view && <Queue key={view.id} intent={view.intent} revision={revision} open={open} close={toggle}/>,
  }
}
