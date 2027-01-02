import { useState } from 'react'
import { returnAllowed } from '../../shared/returns'
import { returnPrompt } from '../../shared/returns/prompt'
import { useStaff } from '../StaffGate'
import { Workspace } from './Workspace'

type Intent = NonNullable<ReturnType<typeof returnPrompt>>
const list: Intent = { action: 'list' }

export function useSaleReturns() {
  const { user, scope } = useStaff()
  const [target, select] = useState<{ intent: Intent; key: number }>()
  const allowed = (intent: Intent) => !scope?.blocked && returnAllowed(user?.role, intent.action)
  const open = (intent: Intent) => select(prev => ({ intent, key: (prev?.key ?? 0) + 1 }))
  const close = () => select(undefined)

  function route(text: string) {
    const intent = returnPrompt(text)
    if (intent && allowed(intent)) open(intent)
    else close()
    return !!intent
  }

  const button = allowed(list) && <button className="secondary" onClick={() => open(list)}>Sale returns</button>
  const panel = target && allowed(target.intent) && <Workspace key={target.key} {...target.intent}
    lookup={receipt => open(receipt ? { action: 'lookup', receipt } : list)} close={close}/>
  return { button, panel, route }
}
