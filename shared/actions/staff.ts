import { register, route } from '../../modules/operations/index'
import { staffPrompt, privatePrompt } from '../staffPrompt'
import { activityPrompt } from '../activity'
import { definePack } from './contract'

export const staff = definePack({
  owner: 'staff', workspace: 'Management',
  routes: [
    register('activity', activityPrompt, () => route('activity', 'read')),
    register('staff', staffPrompt, ({ action }) => route('staff', action === 'open' ? 'read' : 'review')),
  ],
  localOnly: [privatePrompt, text => /\b(?:activity|audit)\b/i.test(text)],
  local: [
    ['activity', 'activity', 'admin', 'read', 'Show activity log'],
    ['activity', 'activity', 'admin', 'read', 'Show activity for batch 1'],
    ['activity', 'activity', 'admin', 'read', 'Show activity for receipt 1'],
    ['activity', 'activity', 'admin', 'read', 'Show activity by sam'],
    ['staff.open', 'staff', 'admin', 'read', 'Show staff'],
    ['staff.create', 'staff', 'admin', 'review', 'Create barista sam'],
    ['staff.role', 'staff', 'admin', 'review', 'Change role of sam to Bakery'],
    ['staff.disable', 'staff', 'admin', 'review', 'Disable staff sam'],
    ['staff.reset', 'staff', 'admin', 'review', 'Reset password for sam'],
    ['staff.enable', 'staff', 'admin', 'review', 'Enable staff sam'],
    ['staff.open', 'staff', 'admin', 'read', 'Show staff permissions for sam'],
    ['staff.disable', 'staff', 'admin', 'review', 'Deactivate staff sam'],
    ['staff.enable', 'staff', 'admin', 'review', 'Reactivate staff sam'],
  ],
})
