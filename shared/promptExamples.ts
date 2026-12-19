import { expiredTransferExamples } from './stockPrompt'
import type { StaffRole } from './staff'
import { localOperation, permits } from './operations'

const management = {
  Books: ['Show chart of accounts', 'Add asset account 1100 Bank', 'Add equity account 3000 Capital',
    'Show accounting periods', 'Open accounting period from 2026-04-01 to 2026-04-30', 'Show books history',
    'Show book entries', 'Open balances on 2026-04-01 debit 1100 1000 credit 3000 1000',
    'Create journal on 2026-04-06 debit 5000 125.50 credit 1100 125.50', 'Reverse entry 6',
    'Lock accounting period starting 2026-04-01',
    'Show the opening trial balance', 'Show trial balance for period starting 2026-04-01'],
  Management: [
    'Show activity log', 'Show activity for batch 1', 'Show activity for receipt 1', 'Show activity by sam',
    'Edit item Cappuccino', 'Set stock rule for item Lime Soda to bought for resale',
    'Edit barcode 200000000002', 'Set stock rule for barcode 00123456 to bought for resale',
    'Show menu items', 'Show archived menu items', 'Show staff', 'Create barista sam',
    'Change role of sam to Bakery', 'Disable staff sam', 'Reset password for sam',
  ],
  Settings: [
    'Set the legal company to Example Foods Private Limited, a private limited company.',
    'Link the current trading brand to my company', 'Show which company runs this café',
    'Add site BAK at Basement in Maharashtra for bakery production',
    'Add site CAF at Ground floor in Maharashtra for café service and retail',
    'Record site BAK as unregistered from 2026-04-01 through 2027-03-31',
    'Record site BAK as registered with GSTIN 27ABCDE1234F1Z5 from 2026-04-01 through 2027-03-31',
    'Preview existing record mapping', 'Show existing record mapping',
    'Show company profile', 'Set company abbreviation to EFP', 'Set company financial year start to April',
    'Show company contacts', 'Set company phone to 9876543210',
    'Add director Asha Rao', 'Show directors', 'Edit director', 'Show authorised signatories',
    'Show all company registrations', 'Show company licences', 'Add licence', 'Add FSSAI licence',
    'Which GSTIN applies to the bakery?', 'Which licences are expiring in the next 60 days?',
    'Identify missing statutory information in our company profile',
    'Add bank account', 'Show company bank accounts',
    'Show company documents', 'Add company document', 'Extract the company details from this incorporation certificate',
    'Add director signature', 'Add payment QR', 'Add company logo', 'Add company seal',
    'Open AI settings', 'Set business name to Nu’Ark', 'Set business address to 3 Main Road',
    'Set default order type to Takeaway', 'Set receipt footer to Thank you', 'Hide contact details on receipts',
    'Preview A4 invoice', 'Upload secondary logo', 'Remove primary logo',
  ],
}

function counterExamples(day: (offset: number) => string) {
  return {
    Counter: [
      'Show current order', 'Add barcode P000001', 'Show held orders', 'Put back resumed order',
      'Show open carts', 'Recover cart AB12CD34', 'Release cart AB12CD34',
      'Clear current order', 'Review cash checkout', 'List today’s receipts', 'Show average order value today',
    ],
    Dashboard: [
      'Show background intelligence', 'Show dashboard', 'Show stock in transit', 'Show requests for bread', 'Show expiry alerts', 'Show production status',
    ],
    Production: [
      'Show forecast accuracy for Cappuccino',
      'What should I bake today?', 'Show production advice for Butter Croissant',
      'Show production advice for Butter Croissant with a sales target of 14',
      'Show recipe for Pineapple Cake', 'Set recipe yield for Sourdough Loaf to 10 units',
      'Set packaging for Sourdough Loaf to 1 Bread bag per unit', 'Remove Bread bag from packaging for Sourdough Loaf',
      'Set batch #1 stage to proofing', 'Record 8 units completed for batch #1, expiry +3 days',
      'Start batch #1 for 8 units, ready ' + day(1) + ' 16:30 IST', 'Record 8 units completed for batch 1',
    ],
  }
}

const transferExamples = [
  'Receive products', 'Receive resale product', 'Receive 6 of item Lime Soda', 'Receive 6 of barcode 00123456',
  'Dispatch 7 units from batch 1', 'Receive 7 units from batch 1', 'Request 2 units from bakery batch 1',
  'Print batch label #1', 'Show dispatches for batch 1', 'Dispatch pieces 1, 2, 3 from batch 1', 'Print piece labels for dispatch 1 of batch 1',
  'Receive pieces 1, 3 from dispatch 1 of batch 1', 'Receive 2 units from dispatch 2 of batch 1',
  'Receive expired piece 2 from dispatch 1 of batch 1', 'Return expired piece 2 from dispatch 1 of batch 1',
  expiredTransferExamples.outlet, expiredTransferExamples.bakery,
  'Cancel remaining request #1 for batch 1',
]

const materialExamples = [
  'Show stock alerts', 'What will run out?', 'What should I order today?', 'Show forecast for Wheat flour',
  'Show expiring materials', 'Show expensive materials', 'Show suppliers with credit', 'Show festival risks',
  'Open festival calendar', 'Create indent from forecast',
  'Open inventory management', 'Receive materials', 'Show material catalogue', 'Add ingredient Malted flour', 'Add packaging Pastry sleeve',
  'Show stock of Wheat flour', 'Trace material ING-0001', 'Edit material ING-0001',
  'Show low stock materials', 'Show expired materials', 'New purchase bill from City Mill invoice CM-01',
  'Show purchase bills', 'Print purchase bill CM-01', 'Receive 2 kg of Wheat flour',
  'Issue 50 g of Wheat flour because test bake',
  'Show suppliers', 'Add supplier City Mill', 'Show supplier City Mill', 'Open purchasing',
  'Create indent for 2 kg of Wheat flour', 'Create indent for low stock', 'New quotation from City Mill for IND-2',
  'Show purchase orders', 'Show quotations', 'Create PO from Q-3', 'Show PO-4', 'Receive invoice for PO-4', 'Read invoice', 'Show prices for Wheat flour',
  'Show supplier balances', 'Record payment for purchase bill CM-01',
  'Record credit note for purchase bill CM-01', 'Return stock for purchase bill CM-01',
  'Receive 500 g of Wheat flour', 'Receive 10 units of Bread bag', 'Show material stock', 'Show material history',
  'Count 100 g of Wheat flour because shift check', 'Dispose 1 unit of Bread bag because torn',
  'Approve packaging Bread bag', 'Reject ingredient Wheat flour',
]

function shiftExamples(day: (offset: number) => string) {
  return {
    Transfers: transferExamples,
    Waste: [
      'Report 1 unit as bakery waste from batch 1', 'Report 1 unit as outlet waste from batch 1',
      'Show pending waste', 'Approve waste report #1 for batch 1', 'Reject waste report #1 for batch 1',
    ],
    'Inventory management': materialExamples,
    'Night close': [
      'Open night close', 'Show previous night close', 'Open saved close for ' + day(-1), 'Recount night close',
      'Show stock shortages', 'Mark shortage #1 as found', 'Confirm shortage #1 as missing',
      'Set counted cash to ₹300.50', 'Set bakery count for batch 1 to 3', 'Set outlet count for batch 1 to 2',
      'Set trading day cutoff to 02:00', 'Set second signer to owner', 'Review night close', 'Sign night close',
    ],
  }
}

export function promptExamples(now: number) {
  const day = (offset: number) => new Date(now + offset * 86400000 + 330 * 60000).toISOString().slice(0, 10)
  return { ...counterExamples(day), ...shiftExamples(day), ...management }
}

export function promptLibrary(role: StaffRole | undefined, now: number) {
  return Object.entries(promptExamples(now)).flatMap(([group, examples]) => {
    const rows = examples.flatMap(text => {
      const operation = localOperation(text)
      return operation && permits(role, operation) ? [{ text, policy: operation.policy }] : []
    })
    return rows.length ? [{ group, rows }] : []
  })
}
