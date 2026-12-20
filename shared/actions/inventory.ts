import { register, route } from '../../modules/operations/index'
import { materialPrompt, mentionsMaterialRequest } from '../materialPrompt'
import { inventoryPrompt } from '../inventory'
import { materialReceiptPrompt } from '../materials'
import { definePack } from './contract'

export const inventory = definePack({
  owner: 'inventory', workspace: 'Inventory management',
  routes: [
    register('materials', materialPrompt, intent => {
      const review = ['receive', 'issue', 'add', 'edit'].includes(intent.action)
      if (intent.action !== 'bills') return route('inventory', review ? 'review' : 'read')
      if (intent.target.action === 'return') return route('inventory', 'review', 'reviewStock')
      if (intent.target.action === 'payment' || intent.target.action === 'credit') return route('inventory', 'review', 'admin')
      return route('inventory', intent.target.action === 'new' ? 'review' : intent.target.action === 'print' ? 'manual' : 'read')
    }),
    register('receipt', materialReceiptPrompt, () => route('materials', 'review')),
    register('inventory', inventoryPrompt, ({ action }) => {
      const decision = action === 'approve' || action === 'reject'
      return route('inventory', action === 'show' ? 'read' : 'review', decision ? 'reviewStock' : 'production')
    }),
  ],
  localOnly: [mentionsMaterialRequest, text => /\b(?:inventory|approve|reject)\b/i.test(text)],
  local: [
    ['inventory.show', 'inventory', 'production', 'read', 'Open inventory management'],
    ['materials.receive', 'inventory', 'production', 'review', 'Receive materials'],
    ['materials.catalog', 'inventory', 'production', 'read', 'Show material catalogue'],
    ['materials.add', 'inventory', 'production', 'review', 'Add ingredient Malted flour'],
    ['materials.add', 'inventory', 'production', 'review', 'Add packaging Pastry sleeve'],
    ['materials.view', 'inventory', 'production', 'read', 'Show stock of Wheat flour'],
    ['materials.view', 'inventory', 'production', 'read', 'Trace material ING-0001'],
    ['materials.edit', 'inventory', 'production', 'review', 'Edit material ING-0001'],
    ['materials.low', 'inventory', 'production', 'read', 'Show low stock materials'],
    ['materials.expired', 'inventory', 'production', 'read', 'Show expired materials'],
    ['materials.bills', 'inventory', 'production', 'review', 'New purchase bill from City Mill invoice CM-01'],
    ['materials.bills', 'inventory', 'production', 'read', 'Show purchase bills'],
    ['materials.bills', 'inventory', 'production', 'manual', 'Print purchase bill CM-01'],
    ['receipt', 'materials', 'production', 'review', 'Receive 2 kg of Wheat flour'],
    ['materials.issue', 'inventory', 'production', 'review', 'Issue 50 g of Wheat flour because test bake'],
    ['materials.bills', 'inventory', 'production', 'read', 'Show supplier balances'],
    ['materials.bills', 'inventory', 'admin', 'review', 'Record payment for purchase bill CM-01'],
    ['materials.bills', 'inventory', 'admin', 'review', 'Record credit note for purchase bill CM-01'],
    ['materials.bills', 'inventory', 'reviewStock', 'review', 'Return stock for purchase bill CM-01'],
    ['receipt', 'materials', 'production', 'review', 'Receive 500 g of Wheat flour'],
    ['receipt', 'materials', 'production', 'review', 'Receive 10 units of Bread bag'],
    ['inventory.show', 'inventory', 'production', 'read', 'Show material stock'],
    ['inventory.show', 'inventory', 'production', 'read', 'Show material history'],
    ['inventory.count', 'inventory', 'production', 'review', 'Count 100 g of Wheat flour because shift check'],
    ['inventory.dispose', 'inventory', 'production', 'review', 'Dispose 1 unit of Bread bag because torn'],
    ['inventory.dispose', 'inventory', 'production', 'review', 'Dispose 501 mg of Wheat flour because expired'],
    ['inventory.approve', 'inventory', 'reviewStock', 'review', 'Approve packaging Bread bag'],
    ['inventory.reject', 'inventory', 'reviewStock', 'review', 'Reject ingredient Wheat flour'],
    ['materials.bills', 'inventory', 'production', 'review',
      'Record supplier invoice from Grain Mill number CM-01 dated 2026-12-18 for 2 kg of Wheat flour at ₹60/kg plus ₹5 tax lot A1 expiry 2026-12-31'],
    ['materials.bills', 'inventory', 'admin', 'review',
      'Record payment for purchase bill CM-01 from Grain Mill amount ₹100 on 2026-12-19 reference PAY-1'],
    ['materials.bills', 'inventory', 'admin', 'review',
      'Record credit note for purchase bill CM-01 amount ₹5 on 2026-12-19 reference CN-1 because price correction'],
    ['materials.bills', 'inventory', 'reviewStock', 'review',
      'Return stock for purchase bill CM-01 lot A1 quantity 100 on 2026-12-19 reference RET-1 because damaged'],
    ['materials.add', 'inventory', 'production', 'review',
      'Add ingredient Malted flour, category Flours, code ING-MALT, HSN 1101, GTIN 4006381333931, reorder 500 g, lead 2 days, shelf life 30 days, cover 7 days, safety 1 day'],
    ['materials.edit', 'inventory', 'production', 'review', 'Edit material ING-0001, reorder 500 g, lead 2 days, clear safety'],
    ['materials.add', 'inventory', 'production', 'review', 'Add packaging Pastry sleeve, category Wraps, reorder 50 units'],
  ],
})
