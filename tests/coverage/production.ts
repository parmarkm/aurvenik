import { actions, combine, controlled, sample, type Routes } from './contract'

const transfer = (first: string, ...others: string[]) => actions('transfers', 'review', first, ...others)
const production = (first: string, ...others: string[]) => actions('production', 'review', first, ...others)
const advice = actions('production', 'read', 'productionAdvice')

export const productionRoutes: Routes = {
  'GET /api/intelligence': actions('dashboard', 'read', 'intelligence'),
  'POST /api/production-advice': advice,
  'POST /api/production-advice/review': controlled('The operator requests model review of the selected forecast.', advice),
  'POST /api/recipes/sale-review': actions('recipes', 'read', 'saleRecipe.review'),
  'PUT /api/recipes/sale-approval': controlled('The Owner confirms packaging or enters a withdrawal reason and confirms.',
    actions('recipes', 'review', 'saleRecipe.approve', 'saleRecipe.withdraw')),
  'GET /api/recipes': actions('recipes', 'read', 'browse.recipe'),
  'PUT /api/recipes': actions('recipes', 'review', 'recipe', 'yield', 'packaging.set', 'packaging.remove', 'packaging.clear'),
  'GET /api/batches': combine(actions('production', 'read', 'batch'), actions('production', 'manual', 'batch'),
    actions('transfers', 'read', 'receiving.open', 'shipment.history', 'stock.pending')),
  'PUT /api/batches/:number/output': combine(production('production.output'), transfer('transfer.output')),
  'PUT /api/batches/:number/production': production('production.stage', 'schedule'),
  'PUT /api/batches/:number/label': controlled('The operator triggers label printing.',
    actions('production', 'manual', 'production.label')),
  'PUT /api/batches/:number/receipts': transfer('transfer.receive', 'shipment.receive', 'shipment.expired', 'stock.expiredTransfer'),
  'PUT /api/batches/:number/dispatches': combine(transfer('transfer.dispatch', 'shipment.send'),
    actions('transfers', 'manual', 'shipment.labels')),
  'PUT /api/batches': production('batch'),
  'PUT /api/purchases': transfer('purchase'),
  'PUT /api/batches/:number/waste/:location': controlled('Reporting staff provide photo evidence.',
    transfer('stock.report', 'transfer.waste')),
  'PUT /api/batches/:number/waste/:id/decision': transfer('stock.approve', 'stock.reject'),
  'GET /api/waste/photos/:id': controlled('A reviewer inspects the selected waste report photo.',
    actions('transfers', 'read', 'stock.pending')),
  'PUT /api/batches/:number/replenishments': transfer('transfer.request'),
  'PUT /api/batches/:number/replenishments/cancel': transfer('stock.cancel'),
}

const inventory = (first: string, ...others: string[]) => actions('inventory', 'review', first, ...others)
const material = (first: string, ...others: string[]) => actions('inventory', 'read', first, ...others)
const bill = (text: string) => sample('inventory', 'review', 'materials.bills', text)

export const materialRoutes: Routes = {
  'GET /api/materials/supply': controlled('Use stock, eligible lots and dated defaults for the selected authorized site.',
    actions('supply', 'read', 'supply.stock', 'supply.pick'), actions('trials', 'read', 'trials.linkTrialIssue')),
  'PUT /api/materials/supply': controlled('The operator checks physical quantities, selects evidence and confirms one change.',
    actions('supply', 'review', 'supply.spec', 'supply.delivery', 'supply.invoice', 'supply.issue', 'supply.reconcile')),
  'GET /api/materials/supply/:id/file': controlled('The operator selects an authorized original document to open.',
    actions('supply', 'manual', 'supply.file')),
  'GET /api/inventory': material('inventory.show'),
  'PUT /api/inventory': inventory('inventory.count', 'inventory.dispose', 'inventory.approve', 'inventory.reject'),
  'GET /api/materials/calendar': sample('planning', 'read', 'alerts', 'Open festival calendar'),
  'PUT /api/materials/calendar': sample('planning', 'review', 'alerts', 'Add festival Diwali from 2026-11-08 to 2026-11-12'),
  'GET /api/materials/procurement': combine(
    actions('procurement', 'read', 'procurement.suppliers', 'procurement.purchasing', 'procurement.show', 'prices'),
    actions('procurement', 'manual', 'procurement.print')),
  'PUT /api/materials/procurement': combine(
    actions('procurement', 'review', 'procurement.supplier', 'procurement.indent', 'procurement.low',
      'procurement.quote', 'procurement.order', 'procurement.close'),
    sample('planning', 'review', 'alerts', 'Create indent from forecast')),
  'GET /api/materials': material('materials.view'),
  'PUT /api/materials/receipts': inventory('materials.receive', 'receipt'),
  'PUT /api/materials/issues': inventory('materials.issue'),
  'GET /api/materials/settlements': sample('inventory', 'read', 'materials.bills', 'Show supplier balances'),
  'PUT /api/materials/settlements': combine(bill('Record payment for purchase bill CM-01'),
    bill('Record credit note for purchase bill CM-01'), bill('Return stock for purchase bill CM-01')),
  'GET /api/materials/book': combine(material('materials.view', 'materials.expired', 'materials.low'),
    actions('planning', 'read', 'alerts')),
  'PUT /api/materials/profile': inventory('materials.edit'),
  'GET /api/materials/catalog': material('materials.catalog'),
  'PUT /api/materials/catalog': inventory('materials.add'),
  'GET /api/materials/bills': combine(material('materials.bills'), actions('inventory', 'manual', 'materials.bills')),
  'PUT /api/materials/bills': controlled('The operator chooses any local invoice file and reviews extracted fields.',
    bill('New purchase bill from City Mill invoice CM-01'), actions('procurement', 'review', 'procurement.receive'),
    actions('procurement', 'manual', 'procurement.document')),
  'GET /api/materials/trace': sample('inventory', 'read', 'materials.view', 'Trace material ING-0001'),
}
