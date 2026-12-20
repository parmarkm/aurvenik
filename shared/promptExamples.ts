import { actionCatalogue, workspaces, type PromptExample } from './actions/index'
import { permits } from './operations'
import { allowsTask } from '../modules/operations/index'
import { insightTopics } from './insights'
import { assignedPrompt } from './workforce/operations'
import type { StaffRole, StaffScope } from './staff'

function groupExamples<T>(rows: PromptExample[], map: (row: PromptExample) => T) {
  return workspaces.map(group => ({
    group, rows: rows.filter(row => row.group === group).map(map),
  })).filter(item => item.rows.length)
}

// Keep the original local-only API for offline consumers.
export function promptExamples(now: number) {
  const local = actionCatalogue(now).filter(row => row.source === 'local')
  const groups = groupExamples(local, row => row.text)
  return Object.fromEntries(groups.map(({ group, rows }) => [group, rows])) as Record<typeof workspaces[number], string[]>
}

export function promptLibrary(role: StaffRole | undefined, now: number) {
  const local = actionCatalogue(now).filter(row => row.source === 'local' && permits(role, row))
  return groupExamples(local, ({ text, policy }) => ({ text, policy }))
}

export function assistantLibrary(role: StaffRole | undefined, now: number, enabled = true, scope?: StaffScope | null) {
  const rows = actionCatalogue(now).filter(row => (enabled || row.source === 'local') && permits(role, row) &&
    (scope === undefined || assignedPrompt(role, scope ?? undefined, row, row.text)))
  const groups = groupExamples(rows, ({ text, policy, source }) => ({ text, policy, source }))
  const insights = Object.values(insightTopics)
    .filter(({ task }) => allowsTask(role, task))
    .map(({ prompt }) => ({ text: prompt, source: 'local' as const, policy: 'read' as const }))
  return insights.length ? [...groups, { group: 'Insights', rows: insights }] : groups
}
