import type { InventoryBalance } from '../../shared/inventory'
import { materialAlias, type MaterialItem } from '../../shared/materialCatalog'
import type { MaterialBill, BillLine } from '../../shared/materialBills'
import { materialKey } from '../../shared/materials'
import type { MaterialBook } from '../api'

export type StockRow = { item: MaterialItem; balance?: InventoryBalance; low: boolean }
export type StockFilter = 'all' | 'available' | 'low' | 'expired' | 'custom' | 'tracked'
export type Selection = { filter: StockFilter; text: string; category: string; kind: string }
export type StockLot = { bill: MaterialBill; line: BillLine; remaining: number; expired: boolean; value: number }

function identity(row: { kind: string; name: string }) {
  return row.kind + ':' + materialKey(row.name)
}

export function stockRows({ items, view }: MaterialBook): StockRow[] {
  const balances = new Map(view.balances.map(row => [identity(row), row]))
  return items.map(item => {
    const balance = balances.get(identity(item))
    const low = item.reorderLevel === undefined ? (balance?.available ?? 1) <= 0 :
      (balance?.available ?? 0) <= item.reorderLevel
    return { item, balance, low }
  }).sort((a, b) => Number(!!b.balance) - Number(!!a.balance) || a.item.name.localeCompare(b.item.name))
}

export function filtered(rows: StockRow[], { filter, text, kind, category }: Selection) {
  const term = materialKey(text)
  return rows.filter(({ item, low, balance }) => {
    if (filter === 'low' && !low) return false
    if (filter === 'custom' && item.source !== 'custom') return false
    if (filter === 'available' && !(balance && balance.available > 0)) return false
    if (filter === 'expired' && !balance?.expired) return false
    if (filter === 'tracked' && !balance) return false
    if ((kind && item.kind !== kind) || (category && item.category !== category)) return false
    if (!term) return true
    const { name, code, gtin, hsn, ins, ifct } = item
    if (gtin && materialAlias(gtin) === materialAlias(term)) return true
    return [name, code, gtin, hsn, ins && 'INS ' + ins, ifct && 'IFCT ' + ifct].some(v => v && materialKey(v).includes(term))
  })
}

// Round once per remaining invoice line, keeping fractional paise until the final division.
export function netAmount(line: Pick<BillLine, 'amount' | 'quantity'>, quantity: number) {
  const divisor = BigInt(Math.round(line.quantity * 1000))
  const remaining = BigInt(Math.round(quantity * 1000))
  return Number((BigInt(line.amount) * remaining + divisor / 2n) / divisor)
}

export function stockLots({ bills, view }: MaterialBook): StockLot[] {
  const lots = new Map(view.lots?.map(row => [row.receiptId, row]))
  // A match prices an existing site delivery. It never creates a second stock lot.
  return bills.filter(bill => !bill.matched).flatMap(bill => bill.lines.map(line => {
    const { remaining = 0, expired = false } = lots.get(line.receiptId) ?? {}
    return { bill, line, remaining, expired, value: netAmount(line, remaining) }
  }))
}
