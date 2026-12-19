import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { AssistantTask } from '../shared/tasks'
import type { Page } from './Header'

export type Request = { task: AssistantTask; text: string; adviceProductId?: string }
export const destination: Record<AssistantTask, Page> = {
  order: 'Point of sale', hold: 'Point of sale', menu: 'Menu items', recipe: 'Recipes', batch: 'Batches',
  branding: 'branding', closing: 'Night close', materials: 'Inventory management', staff: 'Staff', dashboard: 'Dashboard', inventory: 'Inventory management',
  books: 'Books', activity: 'Activity log', general: 'general', receipt: 'receipt', ai: 'ai', sales: 'Sales',
}

type Delivery = { pending?: Request; clear: () => void }
export const PromptRoute = createContext<Delivery | null>(null)

export function useComposer(task?: AssistantTask) {
  const [open, show] = useState(false)
  const next = useContext(PromptRoute)?.pending
  useEffect(() => {
    if (next && !next.adviceProductId && next.task === task) show(true)
  }, [next, task])
  return [open, show] as const
}

type Receiver = {
  task: AssistantTask
  change?: (text: string) => void
  submit: (text: string) => void
}

// Wait for the real composer and its dependencies (recipes, holds etc.) to
// mount. Only the original text is forwarded, exactly once per request.
export function usePromptRoute({ task, change, submit }: Receiver) {
  const route = useContext(PromptRoute)
  const delivered = useRef<Request | null>(null)
  useLayoutEffect(() => {
    const pending = route?.pending
    if (!route || !pending || pending.task !== task || pending === delivered.current) return
    delivered.current = pending
    route.clear()
    change?.(pending.text)
    submit(pending.text)
  }, [route, task, change, submit])
}
