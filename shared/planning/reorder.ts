import type { MaterialItem } from '../materialCatalog'
import { elapsed, lifetime, plusDays, type History } from './history'
import type { Pipeline } from './pipeline'
import type { StockProjection } from './projection'
import type { SupplierOption } from './suppliers'

export function policy(item: MaterialItem, history: History, waste: number, prices: SupplierOption[]) {
  const supplier = prices.find(row => row.leadDays !== undefined)
  const lead = item.leadDays ?? supplier?.leadDays ?? 2
  const leadSource = item.leadDays !== undefined ? 'Material setting' : supplier?.supplier ?? 'Default'
  const cover = item.coverDays ?? 7
  const safety = item.safetyDays ?? 1
  const life = item.shelfLifeDays ?? lifetime(history)
  const usableBuffer = Math.min(safety, life ? life - 1 : safety)
  const reduced = Math.max(1, Math.floor(cover * (1 - Math.min(waste, 0.5))))
  const cycle = Math.min(reduced, life ? life - usableBuffer : reduced)
  const allowMinimum = !life && !waste
  return { lead, leadSource, cover, safety, life, usableBuffer, reduced, cycle, allowMinimum }
}

type Policy = ReturnType<typeof policy>
type Input = {
  today: string; projection: StockProjection; policy: Policy; pending: Pipeline
  available: number; minimum?: number; horizon: number
}

function shortageDate({ projection, today, horizon }: Input) {
  const { firstShortage } = projection
  if (firstShortage && elapsed(today, firstShortage) < horizon) return firstShortage
}

// A minimum triggers a warning. Only use it as a buying target when there
// is no demand estimate and no shelf-life or waste reason to avoid stocking up.
function minimumGap({ projection, policy, pending, available, minimum }: Input, through: string) {
  if (!minimum || !policy.allowMinimum || projection.days.some(row => row.demand > 0)) return 0
  const incoming = pending.arrivals.filter(a => a.day <= through).reduce((total, a) => total + a.quantity, 0)
  return Math.max(0, minimum - available - incoming)
}

function amount(input: Input, shortage?: string) {
  const { projection, policy, pending, today } = input
  const through = plusDays(shortage ?? today, policy.cycle - 1)
  const floor = minimumGap(input, through)
  if (!shortage && !floor) return
  // Dated orders have already been applied on their arrival days by the projection.
  const days = projection.days.filter(row => row.day <= through)
  const deficit = Math.max(floor, days.reduce((sum, row) => sum + row.unmet, 0))
  // Verify outstanding requests and uncertain deliveries before buying the same units again.
  const reserved = pending.indented + pending.overdue + pending.undated
  const quantity = Math.max(0, Math.ceil(deficit - reserved - 1e-8))
  return { through, quantity, split: quantity > 100_000_000, covered: deficit > 0 && quantity === 0 }
}

export function reorder(input: Input) {
  const { today, policy, available, minimum, projection } = input
  const shortage = shortageDate(input)
  const low = available <= (minimum ?? 0)
  const receiveBy = shortage && plusDays(shortage, -Math.min(policy.usableBuffer, elapsed(today, shortage)))
  const orderBy = receiveBy && plusDays(receiveBy, -policy.lead)
  const proposal = amount(input, shortage)
  return {
    low, shortage, receiveBy, orderBy, empty: projection.firstEmpty, quantity: proposal?.quantity ?? 0,
    through: proposal?.through, split: !!proposal?.split, covered: !!proposal?.covered,
    urgent: orderBy ? orderBy <= today : !!proposal?.quantity,
    late: !!orderBy && orderBy < today,
  }
}
