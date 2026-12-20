import { register, route } from '../../modules/operations/index'
import { mentionsWorkforce, workforcePrompt } from '../workforcePrompt'
import { definePack } from './contract'

export const workforce = definePack({
  owner: 'workforce', workspace: 'Management',
  priority: [{ resolve: register('workforce', workforcePrompt, ({ action }) => {
    const read = action === 'list' || action === 'access' || action === 'history'
    return route('staff', read ? 'read' : 'review')
  }) }],
  routes: [],
  localOnly: [mentionsWorkforce],
  local: [
    ['workforce.list', 'staff', 'admin', 'read', 'Show employees'],
    ['workforce.access', 'staff', 'admin', 'read', 'Show access for employee E01'],
    ['workforce.history', 'staff', 'admin', 'read', 'Show employee history'],
    ['workforce.mapping', 'staff', 'admin', 'review', 'Map bakery BAK and outlet CAF'],
    ['workforce.add', 'staff', 'admin', 'review', 'Add employee E01 named Asha Rao as Pastry chef'],
    ['workforce.edit', 'staff', 'admin', 'review', 'Edit employee E01'],
    ['workforce.link', 'staff', 'admin', 'review', 'Link employee E01 to chef'],
    ['workforce.assign', 'staff', 'admin', 'review', 'Set duties for employee E01 to bakery review and dispatch'],
    ['workforce.assign', 'staff', 'admin', 'review', 'Enable recipe trials for employee E01'],
    ['workforce.assign', 'staff', 'admin', 'review', 'Disable recipe trials for employee E01'],
    ['workforce.assign', 'staff', 'admin', 'review', 'Set duties for employee E01 to none'],
    ['workforce.retire', 'staff', 'admin', 'review', 'Retire employee E01'],
    ['workforce.restore', 'staff', 'admin', 'review', 'Restore employee E01'],
  ],
})
