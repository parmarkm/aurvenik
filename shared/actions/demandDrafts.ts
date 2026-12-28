import { register, route } from '../../modules/operations/index'
import { demandDraftPrompt, mentionsDemandDraft } from '../demandDrafts'
import { definePack } from './contract'

export const demandDrafts = definePack({
  owner: 'demandDrafts', workspace: 'Books',
  routes: [register('demandDrafts', demandDraftPrompt, ({ action }) => route('books', action === 'list' ? 'read' : 'review'))],
  localOnly: [mentionsDemandDraft],
  local: [
    ['demandDrafts.list', 'books', 'admin', 'read', 'Show demand drafts'],
    ['demandDrafts.receive', 'books', 'admin', 'review', 'Record demand draft for invoice TI/26/000001'],
    ['demandDrafts.clear', 'books', 'admin', 'review', 'Review demand draft clearance'],
    ['demandDrafts.return', 'books', 'admin', 'review', 'Review demand draft return'],
  ],
})
