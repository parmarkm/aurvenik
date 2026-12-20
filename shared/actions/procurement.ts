import { register, route } from '../../modules/operations/index'
import { pricePrompt } from '../materialPrices'
import { procurementAccess, procurementPrompt } from '../procurementPrompt'
import { definePack } from './contract'

const resolvePurchase = register('procurement', procurementPrompt, intent => {
  const read = ['suppliers', 'show', 'purchasing'].includes(intent.action)
  const manual = intent.action === 'document' || intent.action === 'print'
  return route('inventory', read ? 'read' : manual ? 'manual' : 'review', procurementAccess(intent))
})

// A supplier's labelled GSTIN belongs to its profile. Other tax identifiers
// remain protected by the company registration guard.
function supplierGSTIN(text: string) {
  const value = text.trim().replace(/\s+/g, ' ')
  return /^(?:add|new|register|edit|update) supplier (?!invoice\b|balances?\b).{1,120}? with /i.test(value)
    && /(?: with |, *)gstin \S+/i.test(value)
}

export const procurement = definePack({
  owner: 'procurement', workspace: 'Inventory management',
  priority: [{ claim: supplierGSTIN, resolve: resolvePurchase }],
  routes: [
    register('prices', pricePrompt, () => route('inventory', 'read')),
    resolvePurchase,
  ],
  localOnly: [
    text => /\b(?:Q|IND|PO)-\d+\b/i.test(text),
    text => /\b(?:suppliers?|indents?|quotations?|quotes?|procurement|purchasing|purchase orders?|po)\b/i.test(text),
    text => /\b(?:price (?:of|history|movement|chart|graph|trend)|prices for)\b/i.test(text),
    text => /\b(?:read|scan|import|receive) (?:an? )?invoices?\b/i.test(text),
  ],
  local: [
    ['procurement.suppliers', 'inventory', 'production', 'read', 'Show suppliers'],
    ['procurement.supplier', 'inventory', 'reviewStock', 'review', 'Add supplier City Mill'],
    ['procurement.suppliers', 'inventory', 'production', 'read', 'Show supplier City Mill'],
    ['procurement.purchasing', 'inventory', 'production', 'read', 'Open purchasing'],
    ['procurement.indent', 'inventory', 'production', 'review', 'Create indent for 2 kg of Wheat flour'],
    ['procurement.indent', 'inventory', 'production', 'review', 'Create indent for 2 kg of Wheat flour, 5 units of Bread bag'],
    ['procurement.low', 'inventory', 'production', 'review', 'Create indent for low stock'],
    ['procurement.quote', 'inventory', 'production', 'review', 'New quotation from City Mill for IND-2'],
    ['procurement.purchasing', 'inventory', 'production', 'read', 'Show purchase orders'],
    ['procurement.purchasing', 'inventory', 'production', 'read', 'Show quotations'],
    ['procurement.order', 'inventory', 'reviewStock', 'review', 'Create PO from Q-3'],
    ['procurement.show', 'inventory', 'production', 'read', 'Show PO-4'],
    ['procurement.receive', 'inventory', 'production', 'review', 'Receive invoice for PO-4'],
    ['procurement.document', 'inventory', 'production', 'manual', 'Read invoice'],
    ['prices', 'inventory', 'production', 'read', 'Show prices for Wheat flour'],
    ['procurement.supplier', 'inventory', 'reviewStock', 'review', 'Edit supplier City Mill'],
    ['procurement.supplier', 'inventory', 'reviewStock', 'review', 'Edit supplier City Mill with GSTIN 29ABCDE1234F1Z1'],
    ['procurement.purchasing', 'inventory', 'production', 'read', 'Show indents'],
    ['procurement.supplier', 'inventory', 'reviewStock', 'review', 'Add supplier City Mill with contact Priya, lead 2 days, credit 30 days'],
    ['procurement.quote', 'inventory', 'production', 'review', 'Record quote from City Mill for 2 kg of Wheat flour at ₹60/kg, 1 kg of Sugar at ₹50/kg'],
    ['procurement.order', 'inventory', 'reviewStock', 'review', 'Create PO to City Mill for 2 kg of Wheat flour at ₹60/kg'],
    ['procurement.close', 'inventory', 'reviewStock', 'review', 'Close PO-1 because supplier cancelled'],
    ['procurement.print', 'inventory', 'production', 'manual', 'Print PO-4'],
    ['procurement.close', 'inventory', 'reviewStock', 'review', 'Close PO-4'],
    ['procurement.document', 'inventory', 'production', 'manual', 'Read quotation'],
    ['procurement.document', 'inventory', 'production', 'manual', 'Read indent'],
    ['procurement.document', 'inventory', 'reviewStock', 'manual', 'Read purchase order'],
  ],
})
