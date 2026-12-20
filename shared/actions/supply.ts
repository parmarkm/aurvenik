import { register, route } from '../../modules/operations/index'
import { mentionsSupply, supplyPrompt } from '../supplyPrompt'
import { definePack } from './contract'

const resolve = register('supply', supplyPrompt, ({ action }) => {
  if (action === 'file') return route('inventory', 'manual')
  return route('inventory', action === 'stock' || action === 'pick' ? 'read' : 'review')
})

export const supply = definePack({
  owner: 'supply', workspace: 'Inventory management',
  priority: [{ claim: mentionsSupply, resolve }],
  routes: [],
  localOnly: [
    text => /\b(?:trials?|unbilled|evidence|deliveries|delivery (?:reference|note|file|lot|[a-z]*\d+)|match(?:ing)? invoices?)\b/i.test(
      text.normalize('NFKC').replace(/\p{Cf}/gu, '').replace(/[\s_.-]+/g, ' ')),
    text => /\b(?:show|view|open|review|receiving|record|attach|upload|download)\b.*\b(?:delivery|evidence|trial)\b/i.test(text),
    text => /\b(?:site stock|purchase defaults?|gross pick)\b/i.test(text),
  ],
  local: [
    ['supply.stock', 'inventory', 'production', 'read', 'Show site stock'],
    ['supply.stock', 'inventory', 'production', 'read', 'Show site stock for ING-0001 at BAK'],
    ['supply.spec', 'inventory', 'production', 'review', 'Set purchase defaults for ING-0001'],
    ['supply.pick', 'inventory', 'production', 'read', 'Calculate gross pick for 111 g of ING-0001 at BAK'],
    ['supply.delivery', 'inventory', 'production', 'review', 'Receive a delivery'],
    ['supply.delivery', 'inventory', 'production', 'review', 'Receive 10 kg of ING-0001 delivery DN-1 at BAK'],
    ['supply.invoice', 'inventory', 'production', 'review', 'Match a supplier invoice'],
    ['supply.invoice', 'inventory', 'production', 'review', 'Match invoice CM-01 to delivery DN-1 at BAK'],
    ['supply.file', 'inventory', 'production', 'manual', 'Show delivery evidence DN-1 at BAK'],
    ['supply.file', 'inventory', 'production', 'manual', 'Show invoice evidence CM-01 at BAK'],
    ['supply.issue', 'inventory', 'production', 'review', 'Issue materials for trial'],
    ['supply.issue', 'inventory', 'production', 'review', 'Issue 0.5 g of ING-0001 for trial RUN-1 at BAK'],
    ['supply.reconcile', 'inventory', 'production', 'review', 'Reconcile a trial'],
    ['supply.reconcile', 'inventory', 'production', 'review', 'Reconcile trial RUN-1 at BAK'],
  ],
})
