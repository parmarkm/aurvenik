import { billDraftSchema, type BillingView } from '../../shared/billing'
import { taxUnits } from '../../shared/tax'
import { newId } from '../operation'
import { roles } from './Settings'
import type { Draft } from './navigation'

const text = (form: FormData, name: string, index = 0) => String(form.getAll(name)[index] ?? '').trim()

function money(form: FormData, name: string, index = 0) {
  const amount = taxUnits(text(form, name, index))
  if (amount === undefined) throw new Error('Enter a non-negative amount in rupees with up to two decimal places.')
  return amount
}

function buyer(form: FormData) {
  if (text(form, 'buyer') !== 'business') return {}
  const gstin = text(form, 'gstin')
  return {
    consent: text(form, 'consent'),
    buyer: {
      name: text(form, 'buyerName'), address: text(form, 'address'), state: text(form, 'state'),
      pin: text(form, 'pin'), ...(gstin && { gstin }),
    },
  }
}

function order(form: FormData, view: BillingView) {
  const lines = form.getAll('productId').map((productId, i) => ({
    productId, quantity: Number(text(form, 'quantity', i)), activity: text(form, 'activity', i),
    supply: text(form, 'supply', i), inclusive: text(form, 'basis', i) === 'inclusive',
    discount: money(form, 'discount', i), place: text(form, 'place', i), placeState: text(form, 'placeState', i),
  }))
  return {
    siteId: text(form, 'siteId'), market: text(form, 'market'), channel: text(form, 'channel'),
    settlement: text(form, 'settlement'), ...buyer(form), lines,
    ...(view.receipt && { receipt: view.receipt.number }),
  }
}

function fields(form: FormData, kind: Draft['action'], view: BillingView) {
  const original = text(form, 'original')
  const reason = text(form, 'reason')
  switch (kind) {
    case 'setup': {
      const mapping = Object.fromEntries([...roles, 'upi', 'card'].map(role => [role, text(form, role)])
        .filter(([role, value]) => (role !== 'upi' && role !== 'card') || !!value))
      const advance = text(form, 'advanceAccount')
      if (advance) mapping.advance = advance
      const terms = { advance: text(form, 'advance'), days: Number(text(form, 'days')) }
      return { kind, policy: { mapping, terms } }
    }
    case 'issue':
    case 'receipt': return { kind: 'issue', order: order(form, view) }
    case 'preorder': {
      const readyAt = new Date(text(form, 'readyAt') + '+05:30').toISOString()
      return { kind, order: order(form, view), readyAt }
    }
    case 'fulfil': return { kind, original }
    case 'cancel': return { kind, original, reason }
    default: return { kind, original, reason, line: Number(text(form, 'line')), amount: money(form, 'amount') }
  }
}

export function proposal(view: BillingView, action: Draft['action'], data: FormData) {
  const change = fields(data, action, view)
  const parsed = billDraftSchema.safeParse({ id: newId(), companyId: view.companyId, revision: view.revision, change })
  if (parsed.success) return parsed.data
  const problem = parsed.error.issues[0]
  throw new Error('Check ' + problem.path.slice(1).join(' · ') + '. ' + problem.message)
}
