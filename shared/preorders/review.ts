import { staffRoleLabels, staffRoles } from '../staff'
import { actionLabels, actions, type PreorderPolicy } from './index'

export function changes(before: PreorderPolicy, after: PreorderPolicy) {
  const differences: string[] = []
  for (const role of staffRoles) {
    for (const key of actions) {
      const allow = after.grants[role].includes(key)
      if (allow !== before.grants[role].includes(key)) {
        differences.push(staffRoleLabels[role] + ' · ' + (allow ? 'Allow ' : 'Remove ') + actionLabels[key])
      }
    }
  }
  for (const field of ['address', 'pin'] as const) {
    if (before[field] !== after[field]) differences.push((field === 'pin' ? 'Postal PIN' : 'Address') +
      (after[field] ? ' required' : ' optional'))
  }
  function assignments(previous: PreorderPolicy, target: PreorderPolicy, label: string) {
    for (const { username, role } of target.assigned) {
      if (!previous.assigned.some(a => a.username === username && a.role === role)) {
        differences.push(label + username + ' · ' + staffRoleLabels[role])
      }
    }
  }
  assignments(after, before, 'Unassign ')
  assignments(before, after, 'Assign ')
  return differences
}
