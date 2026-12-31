import { actionCatalogue, workspaces, type PromptExample } from './actions/index'
import { requiredGrant } from './preorders/requests'
import type { Authority } from './preorders'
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

function visible(role: StaffRole | undefined, row: PromptExample, grants?: Authority | 'failed' | null) {
  if (!role) return false
  if (row.owner === 'pickups' || row.owner === 'advances' || row.owner === 'refunds') {
    if (grants === 'failed' || (grants === null && row.owner === 'pickups')) return false
    if (grants) return !!requiredGrant(row.text)?.some(action => grants.actions.includes(action))
  }
  if (row.owner === 'billing' && ['billing.preorder', 'billing.cancel', 'billing.fulfil'].includes(row.id)) {
    if (grants === 'failed') return false
    const action = row.id === 'billing.preorder' ? 'book' : row.id === 'billing.cancel' ? 'cancel' : 'fulfil'
    if (grants && !grants.actions.includes(action)) return false
  }
  return permits(role, row)
}

export function assistantLibrary(role: StaffRole | undefined, now: number, enabled = true, scope?: StaffScope | null,
  grants?: Authority | 'failed' | null) {
  const rows = actionCatalogue(now).filter(row => (enabled || row.source === 'local') && visible(role, row, grants) &&
    (scope === undefined || assignedPrompt(role, scope ?? undefined, row, row.text)))
  const groups = groupExamples(rows, ({ text, policy, source }) => ({ text, policy, source }))
  const insights = Object.values(insightTopics)
    .filter(({ task }) => allowsTask(role, task))
    .map(({ prompt }) => ({ text: prompt, source: 'local' as const, policy: 'read' as const }))
  return insights.length ? [...groups, { group: 'Insights', rows: insights }] : groups
}
