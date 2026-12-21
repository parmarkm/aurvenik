import { Settings } from 'lucide-react'
import { PrivateView, usePermission } from './StaffGate'

export function AISettingsButton({ open, compact }: { open: () => void; compact?: boolean }) {
  if (!usePermission('admin')) return <p>Ask an admin to manage AI settings.</p>
  return <>
    <PrivateView/>
    <button className={compact ? 'assistant-settings' : 'secondary'} onClick={open}>
      {compact && <Settings size={17}/>}AI settings
    </button>
  </>
}
