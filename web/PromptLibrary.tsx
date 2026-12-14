import { useMemo, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { promptLibrary } from '../shared/promptExamples'
import { useStaff } from './StaffGate'

const labels = { read: 'View', review: 'Review', manual: 'Open' }

export function PromptLibrary({ choose, busy }: { choose: (text: string) => void; busy: boolean }) {
  const role = useStaff().user?.role
  const groups = useMemo(() => promptLibrary(role, Date.now()), [role])
  const [active, select] = useState('')
  const current = groups.find(item => item.group === active) ?? groups[0]
  if (!current) return null
  return <details className="prompt-library">
    <summary>Browse prompts by workspace<ChevronDown size={16}/></summary>
    <select aria-label="Prompt workspace" className="workspace-control" value={current.group}
      disabled={busy} onChange={event => select(event.target.value)}>
      {groups.map(({ group }) => <option key={group}>{group}</option>)}
    </select>
    <p>Pick an example, then edit names, dates or quantities before asking.</p>
    {current.rows.map(({ text, policy }) => <button key={text} type="button" disabled={busy} onClick={() => choose(text)}>
      {text}<small>{labels[policy]}</small>
    </button>)}
  </details>
}
