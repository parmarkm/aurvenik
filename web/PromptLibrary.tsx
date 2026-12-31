import { useMemo, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { assistantLibrary } from '../shared/promptExamples'
import { useStaff } from './StaffGate'

const labels = { read: 'View', review: 'Review', manual: 'Open' }

type Props = { choose: (text: string) => void; busy: boolean; enabled?: boolean }

export function PromptLibrary({ choose, busy, enabled }: Props) {
  const { user, scope, preorders } = useStaff()
  const role = user?.role
  const groups = useMemo(() => assistantLibrary(role, Date.now(), enabled, scope ?? null, preorders ?? null), [role, enabled, scope, preorders])
  const [active, select] = useState('')
  const current = groups.find(item => item.group === active) ?? groups[0]
  if (!current) return null
  return <details className="prompt-library">
    <summary>Browse prompts by workspace<ChevronDown size={16}/></summary>
    <select aria-label="Prompt workspace" className="workspace-control" value={current.group}
      disabled={busy} onChange={event => select(event.target.value)}>
      {groups.map(({ group }) => <option key={group}>{group}</option>)}
    </select>
    <p>{current.group === 'Insights'
      ? 'Ask for a summary, then request details from the same records.'
      : 'Choose an example and edit it. You still confirm changes, select files and print.'}</p>
    {current.rows.map(({ text, policy, source }) => <button key={text} type="button" disabled={busy} onClick={() => choose(text)}>
      {text}<small>{source === 'model' && 'Model · '}{labels[policy]}</small>
    </button>)}
  </details>
}
